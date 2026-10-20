---
name: demo-builder
description: "Build end-to-end Snowflake demo environments for SE customer engagements, either from scratch (company research, synthetic data generated directly into GOLD, optional RAW→GOLD Dynamic Table transforms, governance) or on top of existing customer databases (bring your own data). Produces semantic views, Cortex Search, Cortex Agents, and a branded React app on Snowflake App Runtime. Use when: building a new customer demo, creating demo data, scaffolding a demo environment, building a demo on existing databases, rolling out a customer proof-of-concept. Triggers: demo-builder, build demo, create demo, new demo, customer demo, roll out demo, scaffold demo, demo for customer, SE demo, demo on my database, bring your own data demo."
---

# Demo Builder

Build production-quality Snowflake demo environments for SE customer engagements. Scratch path: synthetic data generated directly into GOLD tables (RAW → SILVER → GOLD Dynamic Tables are an optional component), masking policies, semantic view, Cortex Search, Cortex Agents, a branded React app, and architecture diagrams. BYO path: the same AI layer and app built on the user's existing gold-layer databases.

## When to Use

- SE needs a realistic, branded demo environment for a named customer or prospect
- User has existing Snowflake database(s) and wants a semantic view, agents, and app built on them
- User wants a reproducible setup/teardown runbook for a demo

Not for: a standalone semantic view or agent on production data with no demo context (use the bundled semantic-view / cortex-agent skills).

## Skill Structure

This parent skill runs Step 0 and Phases 1-4, then hands off to child skills. Load each child and reference only when its phase begins.

| Component | Covers | Load when |
|---|---|---|
| `research-company/SKILL.md` | Company profile, personas, pain points | Background subagent after intake (non-interactive mode) |
| `references/data-generation.md` | Synthetic data patterns, sizing | Phase 2 |
| `references/data-testing.md` | Data quality test checklist (core/full tiers) | Step 3.4 (and 2.4 if transforms selected) |
| `references/governance-patterns.md` | Masking policies, roles | Phase 3 |
| `references/ml-patterns.md` | Feature Store, Model Registry, predictions | Phase 4 |
| `build-ai-layer/SKILL.md` | Semantic view, Cortex Search, agents | Phase 5 |
| `build-demo-app/SKILL.md` | Architecture diagrams (Phase 6), then React app (Phase 7, last) | Phases 6-7 |
| `references/sql-runbook.md` | Setup/teardown runbook templates | Throughout; write at the end |

## Execution Model (MANDATORY)

You MUST parallelize. Immediately after the intake form is answered, and BEFORE running any DDL, launch these with the `task` tool using `run_in_background: true` in a SINGLE message:

1. `general-purpose` — (only if Company research = ON) "Run the research-company workflow for {company} in non-interactive mode. Write the brief to {workdir}/research-{company}.md. Do not ask the user questions; use defaults."
2. `general-purpose` — (only if Architecture diagrams = ON) "Produce current/future-state architecture HTML per references/architecture-html.md using {workdir}/research-{company}.md when it exists; poll for it up to 10 minutes, then proceed with intake context only."

After facts are loaded (Step 2.3), launch in background:
3. `general-purpose` — (only if Cortex Search = ON) "Generate unstructured documents for Cortex Search per build-ai-layer Step 5.2 using tables in {db}.GOLD ({db}.RAW if RAW→GOLD transforms is selected). Stage them; do not create the search service."

Rules:
- Do NOT wait on background agents unless their output is the next step on the critical path. Collect with `agent_output` only at the join points (Search service creation, Phase 6 architecture, final summary).
- The React app is NOT started in the background. It is built in Phase 7, after the architecture diagrams are done, as the last build step.
- Subagents do NOT inherit this skill. Every brief must include: company, database, warehouse, workdir, the relevant reference file path, and "do not ask the user questions".
- Never run two subagents that write to the same Snowflake object or the same file path.
- Every subagent must return the SQL it executed so the runbook stays complete.
- If a background agent fails, continue the critical path and report the failure at the end; do not silently skip the component.

## SQL Runbook

**Throughout the entire workflow (including child skills), log every SQL statement executed.** At the end, write `{customer}_demo_setup.sql` and `{customer}_demo_teardown.sql` using the templates in `references/sql-runbook.md`. On the BYO path, the teardown must never drop the user's existing databases.

## Inputs

Collect these in the single intake form (Step 0). Skip anything already answered in the user's first message. If the user says "defaults", ask only for the company name.

| Input | Required | Default | Description |
|---|---|---|---|
| Company / customer name | Yes | -- | Target company for the demo |
| Path | Yes | inferred | Scratch if a company is named, BYO if a database is named |
| source_databases | No | -- | Existing database name(s) to build on. If provided, all tables are treated as gold-layer data and the workflow skips to Phase 5. |
| data_size | No | `medium` | Controls row volume (scratch path only). `small` = quick iteration (~5K fact rows), `medium` = demo-ready (~50K-200K fact rows), `large` = stress-test scale (~500K+ fact rows). Also accepts a raw number to use as the fact-table row target directly. |
| Company research | No | ON | Runs `research-company` as a background subagent |
| Cortex Search | No | ON | Generated documents + search service |
| Role-scoped agent | No | ON (1) | In addition to the general agent; 0 allowed |
| Architecture diagrams | No | ON | Phase 6, background subagent from intake; must finish before the app |
| React app | No | ON | Phase 7, the last build step |
| ML pipeline | No | OFF | Phase 4 |
| RAW→GOLD transforms | No | OFF | When ON: data lands in RAW, then RAW tests (2.4) and GOLD Dynamic Tables (3.2). When OFF: data is generated directly into GOLD tables |
| SILVER layer | No | OFF | Only applies when RAW→GOLD transforms is ON |
| PII masking | No | OFF | Financial masking is always on; PII masking also turns on if PII columns are detected |
| Test tier | No | `full` | `full` = entire `references/data-testing.md` checklist; `core` = the ~10-query core block |
| Focus | No | primary division | Only asked if the company has multiple business units |

## Workflow Overview

Default path (RAW→GOLD transforms OFF). `[bg]` = background subagent, off the critical path.

```
Step 0: Intake (single form)                     STOP 1 of 3
  ├─► [bg] research-company ──────────┐   (narrative/branding only)
  ├─► [bg] architecture HTML ◄────────┘   (Phase 6; needs intake + research)
  ├─► [BYO] Step 0.2 introspect → skip to Phase 5
  └─► Phase 1: Discovery (only if a docs folder is open)
        └─► 2.1 DB/schemas/WH (no RAW/SILVER schemas)
              └─► 2.2/2.3 GOLD dims (one batch) ─► GOLD facts (one batch)
                    ├─► [bg] unstructured docs for Cortex Search
                    └─► 3.3 masking/role ─► 3.4 GOLD tests (only test pass)
                          └─► (Phase 4 ML, if ticked)
                                └─► Phase 5: SV + agents proposal  STOP 2 of 3
                                      └─► SV ─► Search service ─► agents
                                            └─► Phase 6 architecture HTML (join the [bg] agent)
                                                  └─► Phase 7 React app: scaffold, brand, routes, deploy (last)
                                                        └─► runbook + final review   STOP 3 of 3
```

Transforms branch (RAW→GOLD transforms ON) replaces the segment between 2.1 and 3.3:

```
2.1 DB/schemas/WH (+ RAW, + SILVER if ticked)
  └─► 2.2/2.3 RAW dims ─► RAW facts ─► 2.4 RAW tests ─► [3.1 SILVER if ticked] ─► 3.2 GOLD DTs
        └─► 3.3 masking/role ─► 3.4 GOLD tests (reuse the 2.4 query set)
```

---

## Step 0: Intake

**Goal:** Collect every decision in one form so the rest of the build runs without stopping.

### Step 0.1: Intake form (single stop)

Make ONE `ask_user_question` call. Skip any question already answered in the user's first message. If the user says "defaults", use all defaults and ask only for the company name.

- **Q1 "Path"** (single-select): Build from scratch [default if a company is named] | Bring your own data [default if a database is named]
- **Q2 "Data size"** (single-select, scratch only): small (~5K) | medium (~50-200K) [default] | large (500K+)
- **Q3 "Components"** (multiSelect; pre-checked = default ON):
  - [x] Company research (background)
  - [x] Cortex Search over generated docs
  - [x] Role-scoped agent (1)
  - [x] Architecture diagrams
  - [x] React app
  - [ ] ML pipeline (Feature Store + Model Registry)
  - [ ] RAW→GOLD transforms (RAW layer + dynamic tables + RAW tests; default = generate GOLD directly)
  - [ ] SILVER layer (only applies if RAW→GOLD transforms is ticked)
  - [ ] PII masking (financial masking is always on)
  - [x] Full data-test suite (untick for core tier)
- **Q4 "Focus"** (single-select, only if research or the name suggests multiple business units): list detected divisions; default = first/primary division.

Infer, do not ask:
- Brand colors: from research/web; fallback Snowflake blue `#29B5E8`
- Warehouse: `{CUSTOMER}_WH`, MEDIUM
- Personas: from research; fallback "Analyst" + "Executive"

Echo the resulting session context back once, launch the background subagents from the Execution Model, then continue without further stops until the combined semantic view + agent proposal (Step 5.1a).

**MANDATORY STOPPING POINT** (1 of 3): the intake form above. This is the only stop before Phase 5.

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

The company name, research, and component choices all come from the intake form. Proceed to **Phase 1** (or straight to Phase 2 if no docs folder is open).

---

## Phase 1: Discovery & Use Case Definition

*Scratch path only — skipped for BYO.*

**Goal:** Understand the customer, their data landscape, and define the demo use case.

### Step 1.1: Locate source materials (only if a docs folder is open)

Run Steps 1.1-1.2 only if the user has an active folder open in the editor that contains source documents. Otherwise skip to Phase 2 and rely on the background research brief. If a folder is open, scan it for:
- Meeting transcripts, call notes, discovery docs
- Architecture diagrams (PNG, PDF, PPT)
- Data dictionaries, ERDs, schema docs
- Competitor/market research

Do not stop to ask where documents live.

### Step 1.2: Analyze documents (only if Step 1.1 found documents)

Read all available documents. Extract:

| Category | What to capture |
|----------|----------------|
| **Company profile** | Industry, size, PE/public, HQ, key brands/products |
| **Current data stack** | ERP, CRM, planning tools, BI tools, iPaaS, cloud provider |
| **Pain points** | Manual processes, data silos, forecast accuracy, governance gaps |
| **Source systems** | Every system that generates data they care about |
| **Use case** | The primary demo narrative (demand forecasting, customer 360, supply chain, etc.) |
| **Governance needs** | PII, financial data, RBAC requirements — assume masking is always needed |

### Step 1.2b: Data domain

The business area to model comes from intake Q4 ("Focus"). Do not ask again here. If Q4 was not asked (single business line, or the user named the domain), use the domain implied by the user's request and the research brief.

The domain shapes everything downstream: schema design, data generation, semantic view metrics, and agent personas.

### Step 1.3: Echo the use case

State the selected data domain and proposed use case in one short block, then continue to Phase 2. No stop here; the intake form already covered it.

---

## Phase 2: Data Generation

**Goal:** Create the database and realistic synthetic data. By default the data is generated directly into GOLD tables. Only when **RAW→GOLD transforms** is ticked at intake does it land in RAW first.

**Load** `references/data-generation.md` for detailed patterns.

### Step 2.1: Create database and schemas

Create RAW only when RAW→GOLD transforms is ticked, SILVER only when SILVER is also ticked, and ML only when ML is ticked.

```sql
CREATE DATABASE IF NOT EXISTS <CUSTOMER>_DEMO;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.GOLD;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.ANALYTICS;
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.RAW;      -- only if RAW→GOLD transforms
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.SILVER;   -- only if transforms AND SILVER
CREATE SCHEMA IF NOT EXISTS <CUSTOMER>_DEMO.ML;       -- only if ML
CREATE WAREHOUSE IF NOT EXISTS <CUSTOMER>_WH WITH WAREHOUSE_SIZE = 'MEDIUM' AUTO_SUSPEND = 120 AUTO_RESUME = TRUE;
```

### Step 2.2: Design tables

**Default path (transforms OFF):** design the GOLD model directly. These are the tables the semantic view and agents will query.
- Dimensions: `GOLD.DIM_<ENTITY>` (e.g. `GOLD.DIM_CUSTOMER`, `GOLD.DIM_PRODUCT`, `GOLD.DIM_DATE`)
- Facts: `GOLD.FACT_<PROCESS>` (e.g. `GOLD.FACT_SALES`, `GOLD.FACT_ORDERS`), including the computed metrics (margins, net revenue, rates) as columns
- Aggregates: weekly/monthly rollups only if the semantic view needs them

**Transforms path (transforms ON):** design source-shaped RAW tables, named `RAW.<SOURCE_NAME>_<TABLE_NAME>` (e.g. `RAW.NETSUITE_CUSTOMERS`, `RAW.SALESFORCE_OPPORTUNITIES`), mirroring what each source system from Phase 1 would produce. GOLD is built from them in Step 3.2.

On either path, use web search to find:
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

### Step 2.4: Test RAW data quality (only if RAW→GOLD transforms selected)

**Only if RAW→GOLD transforms was ticked at intake; otherwise skip to Step 3.3.** On the default path, the data lives in GOLD and is tested once, in Step 3.4.

**Load** `references/data-testing.md` for the testing checklist.

Data quality is the highest-priority concern of the build. Synthetic data that looks uniform, unrealistic, or has distribution problems will destroy demo credibility.

Run the selected test tier from `references/data-testing.md`:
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

Keep this query set: Step 3.4 reruns it against GOLD.

Show the results inline and continue. Do not stop for review. If a test fails, fix the generation, re-test, and report what you fixed; stop only if a failure can't be fixed without the user's input.

---

## Phase 3: Transformation + Governance

**Goal:** Apply masking and test GOLD on every scratch build. Steps 3.1-3.2 (SILVER and GOLD Dynamic Tables) run only when RAW→GOLD transforms is ticked. On the default path, the GOLD tables already exist from Steps 2.2-2.3.

**Load** `references/governance-patterns.md` for masking policy patterns.

### Step 3.1: SILVER (only if transforms AND SILVER selected)

Skip unless both RAW→GOLD transforms and SILVER were ticked at intake (default OFF). Synthetic data is usually clean, so SILVER mainly matters when the demo story is about cleaning:
- Deduplication, NULL handling, type casting
- Derived columns (e.g., qty_available = qty_on_hand - qty_allocated)
- Data quality filters (e.g., WHERE qty >= 0)
- Calendar/date dimension enrichment

### Step 3.2: Build GOLD Dynamic Tables (only if transforms selected)

**Default path:** skip this step. The GOLD tables were created directly in Steps 2.2-2.3.

**Transforms path:** build GOLD from RAW (or SILVER) with Dynamic Tables:
- `lag = '1 hour'` (demo-appropriate refresh)
- `refresh_mode = 'AUTO'` (let Snowflake choose incremental vs full)
- `warehouse = <CUSTOMER>_WH`

GOLD layer should produce:
- **Dimension tables**: DIM_CUSTOMER, DIM_PRODUCT, DIM_DATE, DIM_WAREHOUSE, etc.
- **Fact tables**: FACT_SALES, FACT_ORDERS, FACT_INVENTORY, etc. with computed metrics (margins, net revenue, etc.)
- **Aggregate tables**: Weekly/monthly rollups if useful for the semantic view

### Step 3.3: Create analyst role + masking policies

Always create governance for demos, on either path:

```sql
CREATE ROLE IF NOT EXISTS <CUSTOMER>_ANALYST COMMENT = 'Analyst role with masked financial data';
GRANT ROLE <CUSTOMER>_ANALYST TO ROLE ACCOUNTADMIN;
GRANT ROLE <CUSTOMER>_ANALYST TO USER <current_user>;
```

Create masking policies for financial columns (cost, margin, pricing) on every build. Add PII masking (email, phone, SSN) only if "PII masking" was ticked at intake or PII columns were generated. Apply the policies to the GOLD tables, plus RAW and SILVER when those layers exist. See `references/governance-patterns.md` for templates.

### Step 3.4: Test GOLD layer (always runs)

**Load** `references/data-testing.md`. The GOLD layer is what the semantic view and agent will query. If the data is wrong here, the entire demo breaks.

Use the test tier selected at intake (full by default; core if "Full data-test suite" was unticked).
- **Default path:** this is the only data-test pass. Run the selected tier of `references/data-testing.md` against the GOLD tables now, including the distribution, referential-integrity, time-series, business-logic, volume and agent-readiness tests listed in Step 2.4.
- **Transforms path:** reuse the query set from Step 2.4 against GOLD instead of re-deriving it.

Verify on either path:
- Computed metrics (margins, aggregates, rates) are mathematically correct
- Masking works: query as the analyst role, confirm NULLs on masked columns
- All planned VQR queries return sensible results against GOLD BEFORE creating the semantic view
- JOINs between GOLD fact and dimension tables produce correct, non-duplicated results

Transforms path only:
- All DTs refresh successfully (`scheduling_state = ACTIVE`)
- Row counts propagate logically from RAW to GOLD

Show the results inline and continue. If a test fails, fix and re-test; do not proceed to Phase 5 until GOLD data is validated.


---

## Phase 4: ML (Optional)

*Scratch path only.*

**Goal:** Add a real ML pipeline (Feature Store, Model Registry, XGBoost or similar) when the use case needs prediction, such as demand forecasting or churn. Do NOT use generic `FORECAST()`. A registered model is what makes the demo credible.

Only run Phase 4 if "ML pipeline" was ticked at intake. Otherwise skip to Phase 5. There is no separate stop here.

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

## Phases 6-7: Architecture Diagrams, then React App

**Load and follow** `build-demo-app/SKILL.md` once agents are created and tested. Phase 6 (architecture HTML) completes before Phase 7 (React app); the app is the last build step.

---

## Troubleshooting

Semantic view, agent, search, and app failures are covered in the child skills. Phase 3 failures (transforms path only):

### Dynamic Table refresh stuck
1. `SELECT * FROM TABLE(INFORMATION_SCHEMA.DYNAMIC_TABLE_REFRESH_HISTORY(NAME => '<TABLE>'))` shows refresh errors.
2. `SHOW DYNAMIC TABLES LIKE '<TABLE>' IN SCHEMA <DB>.<SCHEMA>` and confirm `scheduling_state = 'ACTIVE'`.
3. Upstream DTs must refresh first; check the whole chain.
4. The warehouse must be running and the role needs USAGE on it.

---

## Stopping Points

Three stops, no more:

- ✋ Step 0.1: intake form (path, data size, components, focus)
- ✋ Step 5.1a: combined semantic view design + agent proposal (`build-ai-layer`)
- ✋ Final review: app deployment, architecture diagrams and runbook paths together (`build-demo-app` Final review)

Everything else shows its results inline and continues. Stop early only if a test fails and can't be fixed without the user's input.

## Output

The BYO path produces items 6-12. The scratch path produces all items selected at intake.

1. Database with GOLD and ANALYTICS schemas, plus RAW / SILVER / ML when those components were ticked (scratch)
2. Realistic synthetic data, 2-3 years, with PK/FK constraints declared, generated directly into GOLD by default (scratch)
3. Dynamic Tables from RAW to GOLD, only if RAW→GOLD transforms was ticked (scratch)
4. Masking policies on financial columns, plus PII if selected or detected, on every layer that exists (scratch)
5. Analyst role with grants (scratch)
6. Semantic view with 20+ VQRs
7. Cortex Search service over unstructured content (if selected)
8. General Cortex Agent plus a role-scoped agent if selected, each with sample questions
9. Current-state and future-state architecture HTML diagrams (if selected)
10. Branded React app deployed to App Runtime (if selected)
11. `{customer}_demo_setup.sql` — reproducible setup runbook
12. `{customer}_demo_teardown.sql` — cleanup script, ready to run

Present file paths at the end:
```
Files:
- Setup runbook:  {setup_path}
- Teardown:       {teardown_path}
```
