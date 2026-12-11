---
name: generate-data
description: "Child of demo-builder (Phase 2). Create the demo database, schemas and warehouse, design PK/FK-declared tables, and generate realistic synthetic data: directly into GOLD by default, or only into RAW when Full data pipeline is ticked. Runs standalone given a demo spec .md path. Triggers: demo data generation, generate synthetic demo data, demo tables."
parent_skill: demo-builder
---

Requires: spec `## Intake` (pipeline flag, ML, data_size, history, focus, key source systems), `## Environment`, `## Plan` (tables, key columns, and the questions the data must answer). Snowhouse path: also `## Snowhouse context` and `{workdir}/snowhouse/harvested_context.json`.
Produces: pipeline OFF: GOLD + ANALYTICS schemas with `GOLD.DIM_` / `FACT_` tables loaded. Pipeline ON: RAW + SILVER schemas with `RAW.<SOURCE>_` tables loaded and RAW test results; no GOLD objects. Writes `### Phase 2: Data generation` and appends `-- Phase 2` SQL to the log.
Standalone: point me at a demo spec .md.

# Generate Data (demo-builder Phase 2)

**If pipeline = ON, never create objects in the GOLD schema.** (The empty schema from Step 2.1 is allowed; no tables, views or DTs.)

## GOLD build rule (mutually exclusive paths)

- **Default, GOLD-direct (pipeline OFF):** generate-data creates and loads the GOLD tables directly as plain tables (CREATE TABLE / CREATE TABLE AS), **never Dynamic Tables**. transform-govern skips 3.1-3.2 and runs GOLD tests.
- **Full data pipeline ON (RAW→SILVER→GOLD):** generate-data creates ONLY RAW and SILVER schemas and must NOT create, pre-create or load any GOLD table. transform-govern builds SILVER Dynamic Tables (cleaning: dedup, NULL handling, casts, derived columns) in 3.1, then GOLD Dynamic Tables in 3.2.

**Goal:** Create the database and realistic synthetic data. By default the data is generated directly into GOLD tables. Only when **Full data pipeline** is ticked at intake does it land in RAW first.

**Load** `references/data-generation.md` for detailed patterns.

Read the pipeline flag, data size, history, focus and key source systems from the spec's `## Intake`, and database/warehouse from `## Environment`. Missing values: use `../shared/conventions.md` and note "defaulted".

### Step 2.1: Create database and schemas

Create RAW and SILVER only when Full data pipeline is ticked, and ML only when ML is ticked.

```sql
CREATE DATABASE IF NOT EXISTS <CUSTOMER>_DEMO;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.GOLD;      -- schema only; with pipeline ON, no tables in it here
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.ANALYTICS;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.RAW;      -- only if Full data pipeline
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.SILVER;   -- only if Full data pipeline
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.ML;       -- only if ML
CREATE WAREHOUSE IF NOT EXISTS <CUSTOMER>_WH WITH WAREHOUSE_SIZE = 'MEDIUM' AUTO_SUSPEND = 120 AUTO_RESUME = TRUE;
```

### Governance-aware columns (if Governance ticked at intake)

When Governance is selected, the generated tables **must** include PII, sensitive, and row-filter columns so governance has something to protect. See `references/data-generation.md` § "Governance-aware columns" for the full list and fake-data patterns. Key additions:

- **DIM_CUSTOMER** (or the main person dimension): add `FULL_NAME`, `EMAIL`, `PHONE_NUMBER`, `MAILING_ADDRESS`, `DATE_OF_BIRTH`, `SSN_LAST4`, `CREDIT_LIMIT`. All fake — never real people's data.
- **Every fact table**: ensure financial columns (UNIT_COST, GROSS_MARGIN, MARGIN_PCT, etc.) are present.
- **REGION column**: add to every fact table and DIM_CUSTOMER. Use 4-6 realistic regions. The governance phase uses this as the row-filter dimension.

These columns are generated alongside the standard columns in Steps 2.2-2.3 — not added later.

### Step 2.2: Design tables

**Default path (pipeline OFF):** design the GOLD model directly. Every GOLD table is a plain table (CREATE TABLE + INSERT, or CREATE TABLE AS); never use `CREATE DYNAMIC TABLE` on this path. These are the tables the semantic view and agents will query.
- Dimensions: `GOLD.DIM_<ENTITY>` (e.g. `GOLD.DIM_CUSTOMER`, `GOLD.DIM_PRODUCT`, `GOLD.DIM_DATE`)
- Facts: `GOLD.FACT_<PROCESS>` (e.g. `GOLD.FACT_SALES`, `GOLD.FACT_ORDERS`), including the computed metrics (margins, net revenue, rates) as columns
- Aggregates: weekly/monthly rollups only if the semantic view needs them

**Pipeline path (Full data pipeline ON):** design source-shaped RAW tables, named `RAW.<SOURCE_NAME>_<TABLE_NAME>` (e.g. `RAW.NETSUITE_CUSTOMERS`, `RAW.SALESFORCE_OPPORTUNITIES`), mirroring what each source system in the spec (Intake key source systems, or the Phase 1 research brief) would produce. SILVER and GOLD are built from them in transform-govern Steps 3.1-3.2. **Do not create any GOLD or SILVER table on this path.**

**Snowhouse path (mirror the customer's tables):** the tables come from `harvested_context.json` → `tables`, not from the DIM_/FACT_ naming rule.
- **Names:** keep each table's real name and every column's real name and type (map Snowhouse type aliases: `TEXT` → `VARCHAR`, `REAL` → `FLOAT`, `TIMESTAMP` → `TIMESTAMP_NTZ`). Pipeline OFF: create them in `GOLD` (`GOLD.<REAL_TABLE>`). Pipeline ON: create the same names in `RAW` and let 3.1-3.2 rebuild them in SILVER and GOLD. Put the source `DB.SCHEMA.TABLE` in each table's `COMMENT` as `mirrors <SCHEMA>.<TABLE> (synthetic rows)`, without the database name if it identifies the account.
- **Columns:** create every mined column. Columns no mined query uses may be filled with simple plausible values (NULL ratio from `nullable`). Add a column only when a plan question needs it; record each addition as a deviation.
- **Keys:** declare PK/FK from `relationships` (both `mined` and `inferred`).
- **Values:** categorical columns draw from `sample_values` (the literals the customer filters on), plus a few plausible extras so filters return non-empty, non-total results. Date columns span the history ending today. Fact volumes follow `usage_weight` order (the busiest fact gets the most rows) within the data-size table.
- **Common filters must bite:** for each `common_filters` entry, generate the data so the filtered set is a realistic share (e.g. 60-85% `ACTIVE`), never 0% or 100%.
- **Story signals:** seed 3-4 from the heaviest dimensions and `common_filters` (for example, the region or product line the customer filters on most shows a trend worth explaining). Write them to `## Story signals` as usual.
- **No real rows exist anywhere in this build.** Never query Snowhouse or the customer's account for data values.

On either path, use web search to find (Snowhouse path: only for values the mined `sample_values` don't cover):
- Real product names, SKUs, brands for the customer
- Real customer/retailer names in their industry
- Real vendor/supplier names
- Realistic pricing, volumes, geographic distribution
- Industry-specific data patterns (seasonality, cycles)

**Always declare PRIMARY KEY and FOREIGN KEY constraints** on every table. Snowflake doesn't enforce them, but they serve as metadata that `SHOW PRIMARY KEYS` / `SHOW IMPORTED KEYS` can surface. This enables:
- The BYO path's introspection to work identically on scratch-built data
- Semantic view creation tools (FastGen) to auto-discover joins
- The ontology-stack-builder skill to map relationships automatically

Example (default path):
```sql
CREATE TABLE GOLD.DIM_CUSTOMER (
    CUSTOMER_ID INT PRIMARY KEY,
    CUSTOMER_NAME VARCHAR,
    REGION_ID INT REFERENCES GOLD.DIM_REGION(REGION_ID),
    SEGMENT VARCHAR,
    CREATED_DATE DATE
);

CREATE TABLE GOLD.FACT_OPPORTUNITIES (
    OPPORTUNITY_ID INT PRIMARY KEY,
    CUSTOMER_ID INT REFERENCES GOLD.DIM_CUSTOMER(CUSTOMER_ID),
    PRODUCT_ID INT REFERENCES GOLD.DIM_PRODUCT(PRODUCT_ID),
    AMOUNT NUMBER(12,2),
    CLOSE_DATE DATE,
    STAGE VARCHAR
);
```

Create all dimension tables in one batch first (they have no FKs), then all fact tables in one batch. Issue the independent CREATE/INSERT statements back-to-back, without commentary between tables.

**Row-count assertion (mandatory):** after every INSERT, immediately run `SELECT COUNT(*) FROM <table>`. If the count is 0 or doesn't match expectations, stop and fix before the next dependent INSERT. See `../shared/execution-rules.md` § 3.

**Compile and qualify (mandatory):** compile each generated statement/file with `only_compile=true` before running it, qualify every column with a table alias in joins, and use CREATE TABLE AS (not a Dynamic Table) for seed/lookup/generator data. After a failure, change the SQL before retrying (internal errors like 300010: one unchanged retry). See `../shared/execution-rules.md` § 8-10.

**Safe dimension generation pattern:** avoid `LATERAL` for per-row array picks — it can silently produce 0 rows. Use CTE + CROSS JOIN:
```sql
WITH names AS (SELECT ARRAY_CONSTRUCT('Alice','Bob','Carol') AS f),
base AS (
  SELECT g.n,
         names.f[MOD(ABS(HASH(g.n,'fn')), ARRAY_SIZE(names.f))]::VARCHAR AS fn
  FROM (SELECT SEQ4()+1 AS n FROM TABLE(GENERATOR(ROWCOUNT => <ROWS>))) g
  CROSS JOIN names
)
SELECT ... FROM base;
-- ASSERT: SELECT COUNT(*) FROM <table>;  -- must equal <ROWS>
```

**Parenthesization:** always parenthesize mixed AND/OR filters: `WHERE (a OR b) AND c`.

### Step 2.3: Generate data

Generate 2-3 years of history. Scale row counts based on the `data_size` input (see `references/data-generation.md` for the sizing table). Key principles:
- **Realistic volume**: Enough rows to feel real. Use the `data_size` setting — `medium` (default) produces 20-100 dimension rows and 50K-200K fact rows.
- **Realistic values**: Use real product names from customer's website. Real retailer/customer names. Real geographic locations matching their distribution.
- **Realistic patterns**: Seasonality (holidays, weather), growth trends, promotional spikes, weekday/weekend patterns.
- **Referential integrity**: All FKs must resolve. All IDs must be consistent across tables.
- **Story signals**: Bake 3-4 deliberate patterns into the data that the demo story depends on. Read the spec's `## Story signals` table. For each signal, apply generation multipliers or filters that produce a measurable, testable result. Example: a competitor launch eroding one region's share, a new product ramp, a targeting gap. Assert each signal in the data tests.
- **Data quality tells a story**: The data should support the demo narrative. If showing forecast improvement, actual demand should have patterns an ML model can learn.

Use pure SQL with GENERATOR, UNIFORM, HASH for deterministic synthetic data. Web search to find real product catalogs, customer lists, etc.

**DT compatibility note:** multi-join or aggregated GOLD Dynamic Tables may auto-resolve to `REFRESH_MODE = FULL` rather than incremental. This is acceptable for demos.

#### Data coherence for agent viability

The generated data must produce **coherent, joinable results** that a Cortex Agent can surface as meaningful answers. This means:

1. **FK integrity is non-negotiable:** Every FK value in a fact table MUST reference an existing PK in the parent dimension. Use subqueries to get actual max PK values: `UNIFORM(1, (SELECT COUNT(*) FROM dim_table)::INT, RANDOM())`
2. **Dimension coverage:** Every dimension value should appear in at least some fact rows. Avoid generating 100 products but only referencing 5 of them in orders.
3. **Realistic distributions, not uniform noise:** Revenue should cluster around a realistic mean with outliers. Time-series data should show trends or seasonality. Use HASH-based deterministic patterns (see data-generation.md) rather than pure UNIFORM for key metrics.
4. **Cross-table consistency:** If a customer has a "premium" tier, their order values should skew higher. If a store is in a large metro, it should have more transactions. Build these correlations into the generation logic.
5. **Pre-validate agent-answerable questions:** Before moving on, mentally trace 3-5 questions the agent will need to answer and confirm the data can produce non-trivial results for each.

### Step 2.4: Test RAW data quality (only if Full data pipeline selected)

**Only if Full data pipeline was ticked at intake; otherwise skip this step.** On the default path, the data lives in GOLD and is tested once, in transform-govern Step 3.4.

**Load** `../shared/data-testing.md` for the testing checklist.

Data quality is the highest-priority concern of the build. Synthetic data that looks uniform, unrealistic, or has distribution problems will destroy demo credibility.

Run the selected test tier from `../shared/data-testing.md`:
- **full** (default): the entire checklist, 20+ queries.
- **core** (if "Full data-test suite" was unticked): the core block only, about 10 queries in one pass (FK orphans = 0, row counts, P10/P50/P90 + CV on the top 3 measures, monthly seasonality, 3-5 agent-readiness questions).

The full tier covers:

**Distribution tests (non-uniformity is critical):**
1. Check that values have realistic variance — NOT uniform distributions. Revenue should have outliers, occupancy should vary by community, costs should cluster differently by region.
2. Verify standard deviations, percentile distributions (P10/P25/P50/P75/P90), and coefficient of variation for all key numeric columns.
3. Check that categorical columns have realistic skew (not all values equally distributed).

**Referential integrity:**
4. All FK joins produce zero orphans.
5. Cross-table consistency (IDs match, dates align).

**Time series tests:**
6. Verify seasonality patterns (monthly/quarterly variation, not flat).
7. Check for year-over-year growth trends.
8. Ensure no date gaps.

**Business logic tests:**
9. Key ratios are within industry norms (margins, occupancy rates, staffing ratios, conversion rates).
10. Computed columns are mathematically correct.
11. Rates and prices follow the right hierarchy (e.g., memory care > assisted > independent).

**Volume and coverage:**
12. Row counts match expectations per table.
13. Geographic distribution matches the customer's real footprint.
14. All dimension values are well-represented in fact tables.

**Agent readiness check:**
15. Run 3-5 representative natural-language questions as SQL against the data. These are the questions the agent will eventually need to answer. Confirm each returns meaningful, non-empty, non-uniform results. If a question returns all NULLs, all zeros, or identical rows, fix the data generation before proceeding.

Keep this query set: write it to `{workdir}/{customer}_test_queries.sql` and record the path in the outputs; transform-govern Step 3.4 reruns it against GOLD.

Show the results inline and continue. Do not stop for review. If a test fails, fix the generation, re-test, and report what you fixed; stop only if a failure can't be fixed without the user's input.

## Outputs (write to `### Phase 2: Data generation`)

- Status: done / failed
- Schemas created; tables created (FQNs) with row counts
- GOLD tables created: N (pipeline OFF) or **0** (pipeline ON; verify with `SHOW TABLES IN SCHEMA <DB>.GOLD` returning nothing)
- Test results summary (Step 2.4, pipeline ON) and the path to the saved test query set
- Any values taken as "defaulted"
