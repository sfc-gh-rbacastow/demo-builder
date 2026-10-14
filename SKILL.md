---
name: demo-builder
description: "Build end-to-end Snowflake demo environments for SE customer engagements, either from scratch (company research, synthetic data, DT transformations, governance) or on top of existing customer databases (bring your own data). Produces semantic views, Cortex Search, Cortex Agents, and a branded React app on Snowflake App Runtime. Use when: building a new customer demo, creating demo data, scaffolding a demo environment, building a demo on existing databases, rolling out a customer proof-of-concept. Triggers: demo-builder, build demo, create demo, new demo, customer demo, roll out demo, scaffold demo, demo for customer, SE demo, demo on my database, bring your own data demo."
---

# Demo Builder

Build production-quality Snowflake demo environments for SE customer engagements. Scratch path: synthetic data (RAW → SILVER → GOLD via DTs), masking policies, semantic view, Cortex Search, Cortex Agents, a branded React app, and architecture diagrams. BYO path: the same AI layer and app built on the user's existing gold-layer databases.

## When to Use

- SE needs a realistic, branded demo environment for a named customer or prospect
- User has existing Snowflake database(s) and wants a semantic view, agents, and app built on them
- User wants a reproducible setup/teardown runbook for a demo

Not for: a standalone semantic view or agent on production data with no demo context (use the bundled semantic-view / cortex-agent skills).

## Skill Structure

This parent skill runs Step 0 and Phases 1-4, then hands off to child skills. Load each child and reference only when its phase begins.

| Component | Covers | Load when |
|---|---|---|
| `research-company/SKILL.md` | Company profile, personas, pain points | Optional, Step 0.3 |
| `references/data-generation.md` | Synthetic data patterns, sizing | Phase 2 |
| `references/data-testing.md` | Data quality test checklist | Steps 2.4 and 3.4 (CRITICAL) |
| `references/governance-patterns.md` | Masking policies, roles | Phase 3 |
| `references/ml-patterns.md` | Feature Store, Model Registry, predictions | Phase 4 |
| `build-ai-layer/SKILL.md` | Semantic view, Cortex Search, agents | Phase 5 |
| `build-demo-app/SKILL.md` | React app and architecture diagrams | Phases 6-7 |
| `references/sql-runbook.md` | Setup/teardown runbook templates | Throughout; write at the end |

## SQL Runbook

**Throughout the entire workflow (including child skills), log every SQL statement executed.** At the end, write `{customer}_demo_setup.sql` and `{customer}_demo_teardown.sql` using the templates in `references/sql-runbook.md`. On the BYO path, the teardown must never drop the user's existing databases.

## Inputs

Collect or infer these during Step 0 and Phase 1. Prompt only for missing required values.

| Input | Required | Default | Description |
|---|---|---|---|
| Company / customer name | Yes | -- | Target company for the demo |
| source_databases | No | -- | Existing database name(s) to build on. If provided, all tables are treated as gold-layer data and the workflow skips to Phase 5. |
| data_size | No | `medium` | Controls row volume (scratch path only). `small` = quick iteration (~5K fact rows), `medium` = demo-ready (~50K-200K fact rows), `large` = stress-test scale (~500K+ fact rows). Also accepts a raw number to use as the fact-table row target directly. |

## Workflow Overview

```
Step 0: Entry Point
  Step 0.1  -> Choose: bring your own data or build from scratch
  Step 0.2  -> [BYO] Introspect databases, identify domain + personas + outcomes
  Step 0.3  -> [Scratch] Get company name, optionally run research-company
  STOP      -> Starting point confirmed
             -> BYO skips to Phase 5
             -> Scratch continues to Phase 1

Phase 1: Discovery (scratch path only)
  Step 1.1  -> Locate source materials
  Step 1.2  -> Analyze documents
  Step 1.2b -> Disambiguate data domain (if multi-domain company)
  Step 1.3  -> Validate use case
  STOP      -> Discovery summary approved

Phase 2: Data Generation (scratch path only)
  Step 2.1  -> Create database and schemas
  Step 2.2  -> Design RAW tables
  Step 2.3  -> Generate data (with coherence checks + configurable sizing)
  Step 2.4  -> Test RAW data quality (including agent-readiness check)
  STOP      -> Data quality validated

Phase 3: Transformation + Governance (scratch path only)

Phase 4: ML (optional, scratch path only)

Phase 5: Semantic View + Search + Agents      [build-ai-layer]
  Step 5.1a -> Propose semantic view design
  STOP      -> Semantic view proposal approved
  Step 5.1b -> Create semantic view
  Step 5.2  -> Create unstructured data + Search Service
  Step 5.3a -> Propose agents (general + role-scoped)
  STOP      -> Agent proposals approved
  Step 5.3b -> Create agents + test

Phase 6: React App                            [build-demo-app]

Phase 7: Architecture Diagrams                [build-demo-app]
```

---

## Step 0: Entry Point

**Goal:** Determine whether the user has existing Snowflake databases to build on, or wants to generate everything from scratch.

### Step 0.1: Choose path

Use `ask_user_question` to present two options:

- **"Bring your own data"** — "I have existing Snowflake database(s) I want to build a semantic view and agents on."
- **"Build from scratch"** — "I want to generate a demo environment for a company from the ground up."

If the user's initial message already implies one path (e.g., they named a company → scratch, they named a database → BYO), skip the question and proceed with that path.

### Step 0.2: Bring-your-own path

If the user chose BYO:

1. **Collect database name(s)** — ask for one or more database names. Just databases, not schemas.

2. **Introspect each database:**

   **Inventory and structure:**
   ```sql
   SHOW SCHEMAS IN DATABASE <DB>;
   SHOW TABLES IN DATABASE <DB>;
   SHOW VIEWS IN DATABASE <DB>;
   SHOW SEMANTIC VIEWS IN DATABASE <DB>;
   ```

   **Primary keys and foreign keys** — run these for each schema to discover the relationship graph:
   ```sql
   SHOW PRIMARY KEYS IN DATABASE <DB>;
   SHOW IMPORTED KEYS IN DATABASE <DB>;
   ```
   This gives you the full PK/FK graph across all tables. Use it to map which tables reference which, and identify fact tables (many FKs) vs. dimension tables (referenced by many FKs) vs. junction/bridge tables (composite PK with 2+ FKs and few other columns).

   **Sample data** — for 3-5 representative tables across schemas:
   ```sql
   DESCRIBE TABLE <DB>.<SCHEMA>.<TABLE>;
   SELECT * FROM <DB>.<SCHEMA>.<TABLE> LIMIT 10;
   ```

   **Existing semantic views** — if `SHOW SEMANTIC VIEWS` returned results, describe each to extract curated metadata:
   ```sql
   DESCRIBE SEMANTIC VIEW <DB>.<SCHEMA>.<SV_NAME>;
   ```
   Extract column descriptions, defined relationships, metrics, and dimensions. This is reusable context — if a semantic view already describes a table well, reuse its definitions rather than rebuilding from scratch in Phase 5.

3. **Classify tables:**
   Using the PK/FK graph and column metadata, classify each table:
   - **Dimension / lookup** — single PK, referenced by other tables via FK, has name/label columns, relatively low row count
   - **Fact / event** — has multiple FK columns pointing to dimensions, date/timestamp columns, numeric measure columns, high row count
   - **Junction / bridge** — composite PK made of 2+ FKs, few non-FK columns (represents many-to-many relationships)
   - **Aggregate / summary** — pre-computed rollups (period-level aggregates, running totals)

   This classification directly informs Phase 5: dimensions become semantic view entities, facts become the metric source, and FK relationships become semantic view joins.

4. **Analyze what the data represents:**
   - Identify the business domain (finance, healthcare, retail, supply chain, etc.)
   - Identify the key entities and how they relate (using the FK graph)
   - Identify the likely personas who own or consume this data (analyst, ops manager, portfolio manager, executive, etc.)
   - Note the high-value questions this data could answer
   - Summarize any existing semantic view coverage and what gaps remain

5. **Confirm findings with the user** via `ask_user_question`:
   - Present the inferred domain, table classification (fact/dim/junction), and entity-relationship summary
   - Present the inferred personas
   - Ask: "Who is the demo audience? What role(s) will be using this?"
   - Ask: "What outcomes or questions are most important for your demo?"

6. **Set session context** for downstream phases:
   - Customer/company name (derived from database name or user input)
   - Business domain
   - Table classification map (which tables are facts, dims, junctions)
   - FK relationship graph (which tables join to which, on what keys)
   - Existing semantic view metadata (if any)
   - Target personas and their priorities
   - Key questions/outcomes the demo should answer
   - All discovered tables are treated as **gold-layer data** — no RAW/SILVER creation

7. **Skip to Phase 5** — load `build-ai-layer/SKILL.md` and pass it this context. The table classification, FK graph, persona context, and any existing semantic view metadata gathered here directly shape the semantic view design, agent system prompts, VQRs, and sample questions.

### Step 0.3: Build-from-scratch path

If the user chose scratch:

1. Ask for the **company name** (if not already provided)
2. Suggest running the `research-company` child skill (`research-company/SKILL.md`) first to gather context on the company, its business units and personas, pain points, and Snowflake fit. This is optional but recommended — the research output directly informs Phase 1 discovery.
3. Proceed to **Phase 1** as normal.

**MANDATORY STOPPING POINT**: Present the chosen path and gathered context. Get user confirmation before proceeding to the next phase.

---

## Phase 1: Discovery & Use Case Definition

*Scratch path only — skipped for BYO.*

**Goal:** Understand the customer, their data landscape, and define the demo use case.

### Step 1.1: Locate source materials

Check if the user has an active folder open in the editor. If so, scan it for:
- Meeting transcripts, call notes, discovery docs
- Architecture diagrams (PNG, PDF, PPT)
- Data dictionaries, ERDs, schema docs
- Competitor/market research

If no folder is open or materials are sparse, ask the user where documents live.

### Step 1.2: Analyze documents

Read all available documents. Extract:

| Category | What to capture |
|----------|----------------|
| **Company profile** | Industry, size, PE/public, HQ, key brands/products |
| **Current data stack** | ERP, CRM, planning tools, BI tools, iPaaS, cloud provider |
| **Pain points** | Manual processes, data silos, forecast accuracy, governance gaps |
| **Source systems** | Every system that generates data they care about |
| **Use case** | The primary demo narrative (demand forecasting, customer 360, supply chain, etc.) |
| **Governance needs** | PII, financial data, RBAC requirements — assume masking is always needed |

### Step 1.2b: Disambiguate data domain

If the target company operates across multiple business areas or divisions (e.g., a bank has wealth management, asset servicing, asset management, and investment banking), **do not assume which domain to model**. Use `ask_user_question` to present the identified business areas and ask:

- Which business area or division is the demo audience?
- Which data domain(s) are most relevant? (e.g., "We're demoing to the asset management team — focus on portfolio performance and client reporting")
- Are there specific job roles in the audience? (e.g., portfolio manager, risk analyst, ops lead)

This step can be skipped when:
- The user already specified the domain in their initial request
- The company has a single obvious business line
- Source materials clearly indicate a single use case domain

The answer here shapes everything downstream: schema design, data generation, semantic view metrics, and agent personas.

### Step 1.3: Validate use case with user

Present findings, selected data domain, and proposed use case. Get explicit approval before proceeding.

**MANDATORY STOPPING POINT**: Present discovery summary and get user approval.

---

## Phase 2: Data Generation

**Goal:** Create database, RAW schema, and realistic synthetic data.

**Load** `references/data-generation.md` for detailed patterns.

### Step 2.1: Create database and schemas

```sql
CREATE DATABASE IF NOT EXISTS <CUSTOMER>_DEMO;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.RAW;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.SILVER;  -- only if needed
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.GOLD;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.ML;       -- only if ML phase
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.ANALYTICS;
CREATE WAREHOUSE IF NOT EXISTS <CUSTOMER>_WH WITH WAREHOUSE_SIZE = 'MEDIUM' AUTO_SUSPEND = 120 AUTO_RESUME = TRUE;
```

### Step 2.2: Design RAW tables

Naming convention: `RAW.<SOURCE_NAME>_<TABLE_NAME>`

Examples: `RAW.NETSUITE_CUSTOMERS`, `RAW.SALESFORCE_OPPORTUNITIES`, `RAW.EDI_PURCHASE_ORDERS`

For each source system identified in Phase 1, design tables that mirror what the real source would produce. Use web search to find:
- Real product names, SKUs, brands for the customer
- Real customer/retailer names in their industry
- Real vendor/supplier names
- Realistic pricing, volumes, geographic distribution
- Industry-specific data patterns (seasonality, cycles)

**Always declare PRIMARY KEY and FOREIGN KEY constraints** on every table. Snowflake doesn't enforce them, but they serve as metadata that `SHOW PRIMARY KEYS` / `SHOW IMPORTED KEYS` can surface. This enables:
- The BYO path's introspection to work identically on scratch-built data
- Semantic view creation tools (FastGen) to auto-discover joins
- The ontology-stack-builder skill to map relationships automatically

Example:
```sql
CREATE TABLE RAW.NETSUITE_CUSTOMERS (
    CUSTOMER_ID INT PRIMARY KEY,
    CUSTOMER_NAME VARCHAR,
    REGION_ID INT REFERENCES RAW.DIM_REGIONS(REGION_ID),
    SEGMENT VARCHAR,
    CREATED_DATE DATE
);

CREATE TABLE RAW.SALESFORCE_OPPORTUNITIES (
    OPPORTUNITY_ID INT PRIMARY KEY,
    CUSTOMER_ID INT REFERENCES RAW.NETSUITE_CUSTOMERS(CUSTOMER_ID),
    PRODUCT_ID INT REFERENCES RAW.DIM_PRODUCTS(PRODUCT_ID),
    AMOUNT NUMBER(12,2),
    CLOSE_DATE DATE,
    STAGE VARCHAR
);
```

Create dimension tables first (they have no FKs), then fact tables (which reference dimensions). This ensures FK references resolve at creation time.

### Step 2.3: Generate data

Generate 2-3 years of history. Scale row counts based on the `data_size` input (see `references/data-generation.md` for the sizing table). Key principles:
- **Realistic volume**: Enough rows to feel real. Use the `data_size` setting — `medium` (default) produces 20-100 dimension rows and 50K-200K fact rows.
- **Realistic values**: Use real product names from customer's website. Real retailer/customer names. Real geographic locations matching their distribution.
- **Realistic patterns**: Seasonality (holidays, weather), growth trends, promotional spikes, weekday/weekend patterns.
- **Referential integrity**: All FKs must resolve. All IDs must be consistent across tables.
- **Data quality tells a story**: The data should support the demo narrative. If showing forecast improvement, actual demand should have patterns an ML model can learn.

Use pure SQL with GENERATOR, UNIFORM, HASH for deterministic synthetic data. Web search to find real product catalogs, customer lists, etc.

#### Data coherence for agent viability

The generated data must produce **coherent, joinable results** that a Cortex Agent can surface as meaningful answers. This means:

1. **FK integrity is non-negotiable:** Every FK value in a fact table MUST reference an existing PK in the parent dimension. Use subqueries to get actual max PK values: `UNIFORM(1, (SELECT COUNT(*) FROM dim_table)::INT, RANDOM())`
2. **Dimension coverage:** Every dimension value should appear in at least some fact rows. Avoid generating 100 products but only referencing 5 of them in orders.
3. **Realistic distributions, not uniform noise:** Revenue should cluster around a realistic mean with outliers. Time-series data should show trends or seasonality. Use HASH-based deterministic patterns (see data-generation.md) rather than pure UNIFORM for key metrics.
4. **Cross-table consistency:** If a customer has a "premium" tier, their order values should skew higher. If a store is in a large metro, it should have more transactions. Build these correlations into the generation logic.
5. **Pre-validate agent-answerable questions:** Before moving on, mentally trace 3-5 questions the agent will need to answer and confirm the data can produce non-trivial results for each.

### Step 2.4: Test RAW data quality (MOST IMPORTANT STEP)

**Load** `references/data-testing.md` for the comprehensive testing checklist.

This is THE MOST CRITICAL STEP of the entire demo build. Data quality is the highest-priority task — the threshold for acceptance is very high. Synthetic data that looks uniform, unrealistic, or has distribution problems will destroy demo credibility.

Run ALL tests from the data-testing reference. At minimum:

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

Run 20+ validation queries. Visualize distributions. Fix issues and re-test. Expect 2-3 rounds of generate-test-fix-retest. Do NOT move on until every test passes and the data tells a believable, non-uniform story.

**Agent readiness check:**
15. Run 3-5 representative natural-language questions as SQL against the data. These are the questions the agent will eventually need to answer. Confirm each returns meaningful, non-empty, non-uniform results. If a question returns all NULLs, all zeros, or identical rows, fix the data generation before proceeding.

**MANDATORY STOPPING POINT**: Present comprehensive data quality validation results with visualizations.

---

## Phase 3: Transformation + Governance

**Goal:** Build SILVER (if needed) and GOLD layers with Dynamic Tables. Apply masking policies.

**Load** `references/governance-patterns.md` for masking policy patterns.

### Step 3.1: Determine if SILVER is needed

SILVER is needed when RAW data requires cleaning/standardization:
- Deduplication, NULL handling, type casting
- Derived columns (e.g., qty_available = qty_on_hand - qty_allocated)
- Data quality filters (e.g., WHERE qty >= 0)
- Calendar/date dimension enrichment

If RAW data is already clean (common in synthetic demos), skip SILVER and go RAW → GOLD.

### Step 3.2: Build Dynamic Tables

All transformations must use Dynamic Tables with:
- `lag = '1 hour'` (demo-appropriate refresh)
- `refresh_mode = 'AUTO'` (let Snowflake choose incremental vs full)
- `warehouse = <CUSTOMER>_WH`

GOLD layer should produce:
- **Dimension tables**: DIM_CUSTOMER, DIM_PRODUCT, DIM_DATE, DIM_WAREHOUSE, etc.
- **Fact tables**: FACT_SALES, FACT_ORDERS, FACT_INVENTORY, etc. with computed metrics (margins, net revenue, etc.)
- **Aggregate tables**: Weekly/monthly rollups if useful for the semantic view

### Step 3.3: Create analyst role + masking policies

Always create governance for demos:

```sql
CREATE ROLE IF NOT EXISTS <CUSTOMER>_ANALYST COMMENT = 'Analyst role with masked financial data';
GRANT ROLE <CUSTOMER>_ANALYST TO ROLE ACCOUNTADMIN;
GRANT ROLE <CUSTOMER>_ANALYST TO USER <current_user>;
```

Create masking policies for financial columns (cost, margin, pricing) and PII (email, phone, SSN if applicable). Apply to ALL layers (RAW through GOLD). See `references/governance-patterns.md` for templates.

### Step 3.4: Test GOLD layer comprehensively (EQUALLY CRITICAL)

**Load** `references/data-testing.md` again — the GOLD layer gets the SAME comprehensive testing as RAW.

This is just as important as RAW testing. The GOLD layer is what the semantic view and agent will query. If the data is wrong here, the entire demo breaks.

Verify:
- All DTs refresh successfully (check scheduling_state = ACTIVE)
- Row counts propagate correctly through layers (RAW row counts should map logically to GOLD)
- Computed metrics (margins, aggregates, rates) are mathematically correct
- Masking works: query as analyst role, confirm NULLs on masked columns
- Run the SAME distribution, time-series, and business-logic tests from Step 2.4 against GOLD tables
- Run all planned VQR queries against GOLD tables to confirm they return sensible results BEFORE creating the semantic view
- Verify that JOINs between GOLD fact and dimension tables produce correct, non-duplicated results

Do NOT proceed to Phase 5 until GOLD data is validated.


---

## Phase 4: ML (Optional)

*Scratch path only.*

**Goal:** Add a real ML pipeline (Feature Store, Model Registry, XGBoost or similar) when the use case needs prediction, such as demand forecasting or churn. Do NOT use generic `FORECAST()`. A registered model is what makes the demo credible.

**MANDATORY STOPPING POINT**: Only proceed if the user explicitly requests ML.

**Load** `references/ml-patterns.md`. It holds the SQL and stored procedure templates for each step.

1. **Feature engineering** (Section 1): `ML.TRAINING_DATA` from GOLD with target, lag features (7/30/90d), rolling aggregates, categorical and time features, a `SPLIT_FLAG` (last 90 days = TEST), and key columns for joining back to GOLD.
2. **Train** (Section 2): `ML.TRAIN_MODEL()` stored procedure using Snowpark ML `XGBRegressor`/`XGBClassifier` on TRAIN only, registered with `Registry.log_model()`.
3. **Predict** (Section 3): `ML.<DOMAIN>_PREDICTIONS` via `MODEL!PREDICT()` on TEST only. Include actuals, predictions, error metrics, confidence intervals, and dimension columns so the semantic view can slice them.
4. **Summarize** (Sections 4-5): `ML.MODEL_PERFORMANCE_SUMMARY` (MAPE, MAE, correlation, R²) and `ML.FEATURE_IMPORTANCE` (SHAP preferred).
5. **Test** (Section 6): predictions vary, MAPE is 5-20%, correlation > 0.80, no leakage, ML tables join to GOLD dimensions, and 3-5 ML questions return meaningful results.

Do NOT proceed to Phase 5 until ML output is validated.

---

## Phase 5: Semantic View + Search + Agents

**Load and follow** `build-ai-layer/SKILL.md`. Pass it the session context: database(s), table classification, FK graph, existing semantic view metadata, personas, target outcomes, customer name, and warehouse.

## Phases 6-7: React App + Architecture Diagrams

**Load and follow** `build-demo-app/SKILL.md` once agents are created and tested.

---

## Troubleshooting

Semantic view, agent, search, and app failures are covered in the child skills. Phase 3 failures:

### Dynamic Table refresh stuck
1. `SELECT * FROM TABLE(INFORMATION_SCHEMA.DYNAMIC_TABLE_REFRESH_HISTORY(NAME => '<TABLE>'))` shows refresh errors.
2. `SHOW DYNAMIC TABLES LIKE '<TABLE>' IN SCHEMA <DB>.<SCHEMA>` and confirm `scheduling_state = 'ACTIVE'`.
3. Upstream DTs must refresh first; check the whole chain.
4. The warehouse must be running and the role needs USAGE on it.

---

## Stopping Points

- ✋ Step 0: entry path and context confirmed
- ✋ Step 1.3: discovery summary and data domain approved (scratch)
- ✋ Step 2.4: data quality and agent-readiness validation reviewed (scratch)
- ✋ Phase 4: ML confirmed (if applicable, scratch)
- ✋ Step 5.1a: semantic view proposal approved (`build-ai-layer`)
- ✋ Step 5.3a: agent proposals approved (`build-ai-layer`)
- ✋ Step 6.5: app deployment verified (`build-demo-app`)
- ✋ Phase 7: architecture diagrams reviewed (`build-demo-app`)

## Output

The BYO path produces items 6-12. The scratch path produces all items.

1. Database with RAW → (SILVER) → GOLD → ML → ANALYTICS schemas (scratch)
2. Realistic synthetic data, 2-3 years, with PK/FK constraints declared (scratch)
3. Dynamic Tables for all transformations (scratch)
4. Masking policies on financial/PII columns across all layers (scratch)
5. Analyst role with grants (scratch)
6. Semantic view with 20+ VQRs
7. Cortex Search service over unstructured content
8. General Cortex Agent plus at least one role-scoped agent, each with sample questions
9. Branded React app deployed to App Runtime
10. Current-state and future-state architecture HTML diagrams
11. `{customer}_demo_setup.sql` — reproducible setup runbook
12. `{customer}_demo_teardown.sql` — cleanup script, ready to run

Present file paths at the end:
```
Files:
- Setup runbook:  {setup_path}
- Teardown:       {teardown_path}
```
