# Semantic View Patterns

## DDL Syntax Rules (Critical)

### Clause ordering (must follow exactly)
```sql
CREATE OR REPLACE SEMANTIC VIEW <DB>.ANALYTICS.<NAME>
  TABLES (...)
  RELATIONSHIPS (...)
  FACTS (...)
  DIMENSIONS (...)
  METRICS (...)
  comment='<description>'
  ai_sql_generation = (...)
  ai_verified_queries = (...);
```

### Syntax gotchas
- `comment='...'` — lowercase `comment`, no space around `=`, single quotes
- `COMMENT = '...'` — WRONG. Will cause syntax error.
- `AS` clause in facts/dimensions specifies the **physical column expression**, not a display name
- Same expression name on different entities is fine (e.g., both CUSTOMER_DIM and WAREHOUSE_DIM can have dimension `city`)
- Primary keys in TABLES clause are optional but improve join optimization

### Table aliases
Use short, meaningful aliases:
```sql
TABLES (
  DATE_DIM as <DB>.GOLD.DIM_DATE primary key (DATE_KEY),
  CUSTOMER_DIM as <DB>.GOLD.DIM_CUSTOMER primary key (CUSTOMER_KEY),
  PRODUCT_DIM as <DB>.GOLD.DIM_PRODUCT primary key (PRODUCT_KEY),
  SALES_FACT as <DB>.GOLD.FACT_SALES primary key (SALES_KEY),
  PREDICTIONS as <DB>.ML.DEMAND_PREDICTIONS,
  MODEL_PERF as <DB>.ML.MODEL_PERFORMANCE_SUMMARY
)
```

## Completeness Checklist

### Tables: Include ALL of these
- All GOLD dimension tables
- All GOLD fact tables
- All ML output tables (predictions, performance, feature importance)
- Any ANALYTICS tables (docs, etc.) — though search service tables may not need to be in SV

### Columns: Include ALL relevant columns
For EVERY table included, expose EVERY column that an analyst might query as either a fact or dimension. Common mistakes:
- Missing brand/category columns on performance tables (causes agent to fail on "accuracy by brand" queries)
- Missing geographic columns (city, state, region)
- Missing date/time columns
- Missing status/flag columns

### Relationships: Connect everything
Every fact table should have relationships to its dimension tables. Pattern:
```sql
RELATIONSHIPS (
  <FACT>_TO_<DIM> as <FACT_ALIAS>(<FK_COL>) references <DIM_ALIAS>(<PK_COL>)
)
```

### Facts vs Dimensions
- **Facts**: Numeric columns that will be aggregated (SUM, AVG, COUNT). Revenue, quantities, costs, percentages, scores.
- **Dimensions**: Categorical/descriptive columns for GROUP BY and filtering. Names, types, categories, dates, statuses, flags.

### Metrics (aggregated measures)
Include 15-25 metrics covering key business measures:
```sql
METRICS (
  TOTAL_REVENUE = AGGREGATE(SUM, SALES_FACT.F_REVENUE),
  TOTAL_CASES = AGGREGATE(SUM, SALES_FACT.F_CASES),
  AVG_MARGIN_PCT = AGGREGATE(AVG, SALES_FACT.F_MARGIN_PCT),
  ORDER_COUNT = AGGREGATE(COUNT, SALES_FACT.F_CASES),
  -- Derived metrics
  REVENUE_PER_CASE = AGGREGATE(SUM, SALES_FACT.F_REVENUE) / NULLIF(AGGREGATE(SUM, SALES_FACT.F_CASES), 0)
)
```

### VQRs (Verified Query Representations)
Include 20+ VQRs covering the most common questions. Pattern:
```sql
ai_verified_queries = (
  <VQR_NAME> AS (
    QUESTION '<natural language question>?'
    VERIFIED_BY '(ANALYST = <user_email>)'
    ONBOARDING_QUESTION true  -- first 4 become sample questions
    SQL '<full SQL query using physical table names, not aliases>'
  ),
  ...
)
```

**VQR SQL rules:**
- Use fully qualified physical table names (e.g., `SARA_LEE_DEMO.GOLD.FACT_SALES`), not semantic view aliases
- Include proper JOINs, GROUP BY, ORDER BY
- Test every VQR SQL independently before including
- Mark first 4 as `ONBOARDING_QUESTION true`

### ai_sql_generation instructions
Include a TABLE USAGE GUIDE:
```sql
ai_sql_generation = (
  INSTRUCTIONS => '
    TABLE USAGE GUIDE:
    - For revenue, sales volume, customer analysis → SALES_FACT joined with dimensions
    - For forecasting, demand planning → DEMAND_PLAN_FACT
    - For ML predictions and accuracy → PREDICTIONS and MODEL_PERF
    - For inventory levels → INVENTORY_FACT
    ...
    IMPORTANT RULES:
    - Always join fact tables to dimension tables for meaningful labels
    - Use ROUND() for financial figures
    - Default to current year when no time period specified
  '
)
```

## Common Pitfalls
1. **Phantom columns**: Referencing columns that don't exist in the physical table. Always verify column names with DESCRIBE TABLE first.
2. **Missing dimensions on ML tables**: MODEL_PERFORMANCE_SUMMARY often has BRAND/CATEGORY directly — expose them as dimensions (e.g., `PERF_BRAND`, `PERF_CATEGORY`).
3. **Wrong AS expression**: `AS` must be the physical column name, not a display label.
4. **Syntax error on comment**: Must be lowercase `comment='...'` not `COMMENT = '...'`.
