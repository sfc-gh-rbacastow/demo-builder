# ML Pipeline Patterns

This reference covers Snowflake MLOps patterns for building ML pipelines in demo environments. Phase 4 is optional — only build if the use case demands it (e.g., demand forecasting, churn prediction, anomaly detection).

## Output Tables

Every ML phase produces these 4 tables in the `ML` schema:

| Table | Purpose |
|-------|---------|
| `ML.TRAINING_DATA` | Feature-engineered training set with train/test split flag |
| `ML.DEMAND_PREDICTIONS` (or domain-specific) | Model output with predictions + confidence intervals |
| `ML.MODEL_PERFORMANCE_SUMMARY` | Accuracy metrics by segment |
| `ML.FEATURE_IMPORTANCE` | SHAP or built-in feature importance scores |

---

## 1. Feature Engineering (ML.TRAINING_DATA)

### Table Pattern

```sql
CREATE OR REPLACE TABLE <DB>.ML.TRAINING_DATA AS
SELECT
    -- Keys for joining back to GOLD
    f.DATE_KEY,
    f.PRODUCT_KEY,
    f.CUSTOMER_KEY,

    -- Target variable
    f.REVENUE AS TARGET_REVENUE,

    -- Numeric features (from facts)
    f.UNITS_SOLD,
    f.UNIT_PRICE,
    f.DISCOUNT_PCT,

    -- Lag features (prior period performance)
    LAG(f.REVENUE, 7) OVER (PARTITION BY f.PRODUCT_KEY ORDER BY f.DATE_KEY) AS REVENUE_LAG_7D,
    LAG(f.REVENUE, 30) OVER (PARTITION BY f.PRODUCT_KEY ORDER BY f.DATE_KEY) AS REVENUE_LAG_30D,

    -- Rolling aggregates
    AVG(f.REVENUE) OVER (PARTITION BY f.PRODUCT_KEY ORDER BY f.DATE_KEY ROWS BETWEEN 30 PRECEDING AND 1 PRECEDING) AS REVENUE_ROLLING_30D_AVG,

    -- Categorical features (from dimensions)
    d_prod.CATEGORY,
    d_prod.BRAND,
    d_cust.REGION,
    d_cust.SEGMENT,

    -- Time features
    d_date.MONTH,
    d_date.DAY_OF_WEEK,
    d_date.IS_HOLIDAY,
    QUARTER(d_date.FULL_DATE) AS QUARTER,

    -- Train/test split: last 90 days = test, rest = train
    CASE
        WHEN d_date.FULL_DATE >= DATEADD('day', -90, CURRENT_DATE()) THEN 'TEST'
        ELSE 'TRAIN'
    END AS SPLIT_FLAG

FROM <DB>.GOLD.FACT_SALES f
JOIN <DB>.GOLD.DIM_PRODUCT d_prod ON f.PRODUCT_KEY = d_prod.PRODUCT_KEY
JOIN <DB>.GOLD.DIM_CUSTOMER d_cust ON f.CUSTOMER_KEY = d_cust.CUSTOMER_KEY
JOIN <DB>.GOLD.DIM_DATE d_date ON f.DATE_KEY = d_date.DATE_KEY
WHERE f.REVENUE IS NOT NULL;
```

### Feature Engineering Rules

- Include **lag features** (7d, 30d, 90d) for time-series use cases
- Include **rolling aggregates** (moving average, moving sum)
- Include **categorical features** from dimension tables (brand, region, segment)
- Include **time features** (month, day of week, quarter, is_holiday)
- Always add a **SPLIT_FLAG** column — last 90 days as TEST, rest as TRAIN
- Keep **key columns** (DATE_KEY, PRODUCT_KEY, etc.) for joining predictions back to GOLD

---

## 2. Model Training (Snowpark ML)

### Stored Procedure Pattern

```sql
CREATE OR REPLACE PROCEDURE <DB>.ML.TRAIN_MODEL()
RETURNS VARCHAR
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python', 'snowflake-ml-python', 'xgboost', 'scikit-learn', 'shap')
HANDLER = 'train'
AS
$$
import snowflake.snowpark as snowpark
from snowflake.ml.modeling.xgboost import XGBRegressor
from snowflake.ml.registry import Registry
import json

def train(session: snowpark.Session) -> str:
    # Load training data
    train_df = session.table('<DB>.ML.TRAINING_DATA').filter("SPLIT_FLAG = 'TRAIN'")
    test_df = session.table('<DB>.ML.TRAINING_DATA').filter("SPLIT_FLAG = 'TEST'")

    # Define features and target
    feature_cols = [
        'UNITS_SOLD', 'UNIT_PRICE', 'DISCOUNT_PCT',
        'REVENUE_LAG_7D', 'REVENUE_LAG_30D', 'REVENUE_ROLLING_30D_AVG',
        'MONTH', 'DAY_OF_WEEK', 'QUARTER'
    ]
    categorical_cols = ['CATEGORY', 'BRAND', 'REGION', 'SEGMENT']
    target_col = 'TARGET_REVENUE'

    # Train XGBoost model using Snowflake ML
    model = XGBRegressor(
        input_cols=feature_cols + categorical_cols,
        label_cols=[target_col],
        output_cols=['PREDICTED_REVENUE'],
        n_estimators=200,
        max_depth=6,
        learning_rate=0.1
    )
    model.fit(train_df)

    # Evaluate on test set
    predictions = model.predict(test_df)

    # Register model in Snowflake Model Registry
    registry = Registry(session=session, database_name='<DB>', schema_name='ML')
    mv = registry.log_model(
        model_name='<CUSTOMER>_REVENUE_MODEL',
        version_name='v1',
        model=model,
        sample_input_data=train_df.select(feature_cols + categorical_cols).limit(10)
    )

    return json.dumps({'status': 'success', 'model': '<CUSTOMER>_REVENUE_MODEL', 'version': 'v1'})
$$;
```

### Training Rules

- Use `snowflake.ml.modeling` wrappers (XGBRegressor, XGBClassifier, RandomForestRegressor) — they handle distributed training on Snowflake warehouses.
- Always **register the model** in Snowflake Model Registry via `Registry.log_model()`.
- Use `RUNTIME_VERSION = '3.11'` and explicit PACKAGES list.
- For demos, `n_estimators=200, max_depth=6, learning_rate=0.1` are reasonable defaults.

---

## 3. Predictions Table (ML.DEMAND_PREDICTIONS)

### Generate Predictions

```sql
-- Use the registered model to generate predictions
CREATE OR REPLACE TABLE <DB>.ML.DEMAND_PREDICTIONS AS
WITH scored AS (
    SELECT
        t.*,
        <DB>.ML.<CUSTOMER>_REVENUE_MODEL!PREDICT(
            UNITS_SOLD, UNIT_PRICE, DISCOUNT_PCT,
            REVENUE_LAG_7D, REVENUE_LAG_30D, REVENUE_ROLLING_30D_AVG,
            MONTH, DAY_OF_WEEK, QUARTER,
            CATEGORY, BRAND, REGION, SEGMENT
        ):PREDICTED_REVENUE::FLOAT AS PREDICTED_REVENUE
    FROM <DB>.ML.TRAINING_DATA t
    WHERE SPLIT_FLAG = 'TEST'
)
SELECT
    DATE_KEY,
    PRODUCT_KEY,
    CUSTOMER_KEY,
    CATEGORY,
    BRAND,
    REGION,
    SEGMENT,
    TARGET_REVENUE AS ACTUAL_REVENUE,
    PREDICTED_REVENUE,
    ABS(PREDICTED_REVENUE - TARGET_REVENUE) AS ABSOLUTE_ERROR,
    CASE WHEN TARGET_REVENUE != 0
        THEN ABS(PREDICTED_REVENUE - TARGET_REVENUE) / ABS(TARGET_REVENUE) * 100
        ELSE NULL
    END AS PERCENTAGE_ERROR,
    PREDICTED_REVENUE * 0.9 AS PREDICTION_LOWER_BOUND,
    PREDICTED_REVENUE * 1.1 AS PREDICTION_UPPER_BOUND
FROM scored;
```

### Predictions Table Rules

- Include **both actual and predicted** values for comparison
- Include **absolute and percentage error** columns
- Include **confidence intervals** (lower/upper bounds) — 10% range is a reasonable demo default
- Retain **dimension keys and categorical columns** (BRAND, REGION, etc.) so the semantic view can slice predictions by any dimension
- Only predict on the TEST split to demonstrate real out-of-sample performance

---

## 4. Model Performance Summary (ML.MODEL_PERFORMANCE_SUMMARY)

```sql
CREATE OR REPLACE TABLE <DB>.ML.MODEL_PERFORMANCE_SUMMARY AS
SELECT
    CATEGORY,
    BRAND,
    REGION,
    COUNT(*) AS N_PREDICTIONS,
    ROUND(AVG(PERCENTAGE_ERROR), 2) AS MAPE,
    ROUND(AVG(ABSOLUTE_ERROR), 2) AS MAE,
    ROUND(CORR(ACTUAL_REVENUE, PREDICTED_REVENUE), 4) AS CORRELATION,
    ROUND(1 - (SUM(POWER(ACTUAL_REVENUE - PREDICTED_REVENUE, 2)) /
               NULLIF(SUM(POWER(ACTUAL_REVENUE - AVG(ACTUAL_REVENUE) OVER (), 2)), 0)), 4) AS R_SQUARED,
    ROUND(AVG(ACTUAL_REVENUE), 2) AS AVG_ACTUAL,
    ROUND(AVG(PREDICTED_REVENUE), 2) AS AVG_PREDICTED
FROM <DB>.ML.DEMAND_PREDICTIONS
GROUP BY CATEGORY, BRAND, REGION;
```

### Performance Metrics

| Metric | What It Measures | Good Range for Demos |
|--------|------------------|---------------------|
| MAPE | Mean Absolute Percentage Error | 5-15% |
| MAE | Mean Absolute Error (in target units) | Depends on scale |
| CORRELATION | Linear correlation between actual and predicted | > 0.85 |
| R_SQUARED | Variance explained by model | > 0.70 |

---

## 5. Feature Importance (ML.FEATURE_IMPORTANCE)

### Using SHAP (preferred for explainability demos)

```sql
CREATE OR REPLACE PROCEDURE <DB>.ML.COMPUTE_FEATURE_IMPORTANCE()
RETURNS VARCHAR
LANGUAGE PYTHON
RUNTIME_VERSION = '3.11'
PACKAGES = ('snowflake-snowpark-python', 'snowflake-ml-python', 'xgboost', 'shap', 'pandas')
HANDLER = 'compute'
AS
$$
import snowflake.snowpark as snowpark
from snowflake.ml.registry import Registry
import shap
import pandas as pd

def compute(session: snowpark.Session) -> str:
    # Load model from registry
    registry = Registry(session=session, database_name='<DB>', schema_name='ML')
    model = registry.get_model('<CUSTOMER>_REVENUE_MODEL').version('v1').load()

    # Sample data for SHAP
    sample_df = session.table('<DB>.ML.TRAINING_DATA').filter("SPLIT_FLAG = 'TRAIN'").sample(n=500).to_pandas()
    feature_cols = [
        'UNITS_SOLD', 'UNIT_PRICE', 'DISCOUNT_PCT',
        'REVENUE_LAG_7D', 'REVENUE_LAG_30D', 'REVENUE_ROLLING_30D_AVG',
        'MONTH', 'DAY_OF_WEEK', 'QUARTER'
    ]
    X = sample_df[feature_cols]

    # Compute SHAP values
    explainer = shap.TreeExplainer(model)
    shap_values = explainer.shap_values(X)

    # Build importance table
    importance_df = pd.DataFrame({
        'FEATURE_NAME': feature_cols,
        'SHAP_IMPORTANCE': abs(shap_values).mean(axis=0),
        'IMPORTANCE_RANK': range(1, len(feature_cols) + 1)
    }).sort_values('SHAP_IMPORTANCE', ascending=False)
    importance_df['IMPORTANCE_RANK'] = range(1, len(importance_df) + 1)
    importance_df['IMPORTANCE_PCT'] = (importance_df['SHAP_IMPORTANCE'] / importance_df['SHAP_IMPORTANCE'].sum() * 100).round(2)

    # Write to table
    sp_df = session.create_dataframe(importance_df)
    sp_df.write.mode('overwrite').save_as_table('<DB>.ML.FEATURE_IMPORTANCE')

    return f'Computed importance for {len(feature_cols)} features'
$$;
```

### Simpler Alternative (built-in feature importance)

If SHAP is too complex for the demo, use XGBoost's built-in `feature_importances_`:

```sql
-- After training, extract feature importance directly from the model
-- This can be done inside the training procedure and written to the table
```

---

## 6. Testing Checklist

Run these checks before moving on from Phase 4:

### Prediction Quality
- [ ] Predictions are NOT all the same value (variance check)
- [ ] MAPE is between 5-20% (not unrealistically perfect, not useless)
- [ ] Correlation between actual and predicted > 0.80
- [ ] R-squared > 0.65
- [ ] Predictions span a reasonable range (not all clustered around the mean)

### Data Integrity
- [ ] TRAINING_DATA row count matches expected (all GOLD fact rows with valid features)
- [ ] DEMAND_PREDICTIONS row count matches TEST split size
- [ ] MODEL_PERFORMANCE_SUMMARY has rows for each CATEGORY/BRAND/REGION combination
- [ ] FEATURE_IMPORTANCE has one row per feature
- [ ] No NULL predictions in DEMAND_PREDICTIONS

### No Data Leakage
- [ ] Predictions are ONLY on TEST split (no training data contamination)
- [ ] Lag features use ONLY past data (no future leakage)
- [ ] Train/test split is time-based, not random

### Joinability
- [ ] DEMAND_PREDICTIONS joins back to GOLD dimension tables on key columns
- [ ] MODEL_PERFORMANCE_SUMMARY columns (CATEGORY, BRAND, REGION) match dimension table values exactly
- [ ] FEATURE_IMPORTANCE is self-contained (no joins needed)

### Agent Readiness
- [ ] Run 3-5 ML-related questions as SQL: "What is the model accuracy?", "Which category has the best predictions?", "What are the top 5 most important features?"
- [ ] All return meaningful, non-empty results
