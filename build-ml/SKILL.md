---
name: build-ml
description: "Child of demo-builder (Phase 4, optional). Build a real ML pipeline over the demo's GOLD tables: training data, Snowpark ML model registered in the Model Registry, predictions, performance and feature importance. Runs standalone given a demo spec .md path. Triggers: demo ML pipeline, demo forecasting model, demo model registry."
parent_skill: demo-builder
---

Requires: spec `## Intake` (ML ticked, focus), `## Environment`, `### Phase 3: Transform & govern` (GOLD tested).
Produces: `ML.TRAINING_DATA`, registered model, `ML.<DOMAIN>_PREDICTIONS`, `ML.MODEL_PERFORMANCE_SUMMARY`, `ML.FEATURE_IMPORTANCE`. Writes `### Phase 4: ML` and appends `-- Phase 4` SQL to the log.
Standalone: point me at a demo spec .md.

# Build ML (demo-builder Phase 4)

*Scratch path only.*

**Goal:** Add a real ML pipeline (Feature Store, Model Registry, XGBoost or similar) when the use case needs prediction, such as demand forecasting or churn. Do NOT use generic `FORECAST()`. A registered model is what makes the demo credible.

Only run Phase 4 if "ML pipeline" is ticked in the spec's `## Intake`. Otherwise the orchestrator skips it. There is no separate stop here.

**Load** `references/ml-patterns.md`. It holds the SQL and stored procedure templates for each step.

1. **Feature engineering** (Section 1): `ML.TRAINING_DATA` from GOLD with target, lag features (7/30/90d), rolling aggregates, categorical and time features, a `SPLIT_FLAG` (last 90 days = TEST), and key columns for joining back to GOLD.
2. **Train** (Section 2): `ML.TRAIN_MODEL()` stored procedure using Snowpark ML `XGBRegressor`/`XGBClassifier` on TRAIN only, registered with `Registry.log_model()`.
3. **Predict** (Section 3): `ML.<DOMAIN>_PREDICTIONS` via `MODEL!PREDICT()` on TEST only. Include actuals, predictions, error metrics, confidence intervals, and dimension columns so the semantic view can slice them.
4. **Summarize** (Sections 4-5): `ML.MODEL_PERFORMANCE_SUMMARY` (MAPE, MAE, correlation, R²) and `ML.FEATURE_IMPORTANCE` (SHAP preferred).
5. **Test** (Section 6): predictions vary, MAPE is 5-20%, correlation > 0.80, no leakage, ML tables join to GOLD dimensions, and 3-5 ML questions return meaningful results.

Do NOT proceed to Phase 5 until ML output is validated.

## Outputs (write to `### Phase 4: ML`)

- Status: done / skipped / failed
- ML tables and model (FQN, version), MAPE / correlation
