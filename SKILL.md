---
name: demo-builder
description: "Build end-to-end Snowflake demo environments for SE customer engagements. Generates realistic synthetic data, transformations (DTs), semantic views, Cortex Search, Cortex Agent, and a branded React app deployed to Snowflake App Runtime. Use when: building a new customer demo, creating demo data, scaffolding a demo environment, rolling out a customer proof-of-concept. Triggers: demo-builder, build demo, create demo, new demo, customer demo, roll out demo, scaffold demo, demo for customer, SE demo."
---

# Demo Builder

Build production-quality Snowflake demo environments for SE customer engagements. Produces: synthetic data (RAW → SILVER → GOLD via DTs), masking policies, semantic view, Cortex Search, Cortex Agent, branded React app on App Runtime, and architecture diagrams.

## Setup

Load references on-demand as each phase begins (not all at once):
- `references/data-generation.md` — Phase 2
- `references/data-testing.md` — Phase 2.4 and Phase 3.4 (CRITICAL)
- `references/governance-patterns.md` — Phase 3
- `references/react-app-patterns.md` — Phase 6
- `references/architecture-html.md` — Phase 7

- `references/ai-layer.md` — Phase 5 (Semantic View DDL, Cortex Search, Cortex Agent)

## SQL Runbook

**Throughout the entire workflow, maintain a running log of every SQL statement executed.** After all phases complete (or when the user stops), write two files:

1. **`{customer}_demo_setup.sql`** — Every CREATE, INSERT, CALL statement in execution order, with section headers. Safe to re-run from scratch.
2. **`{customer}_demo_teardown.sql`** — DROP statements in reverse dependency order (agents first, then semantic views, then search services, then database). Uncommented and ready to run.

Structure the setup runbook with clear section headers:
```sql
-- =============================================
-- {customer_name} Demo Environment Setup
-- Generated: {date}
-- Skill: demo-builder
-- =============================================

-- ── Phase 2: Data Environment ─────────────────
-- ── 2.1 Database & Schemas
-- ── 2.2 Tables (DDL)
-- ── 2.3 Dimension Data (INSERT)
-- ── 2.4 Fact Data (INSERT)

-- ── Phase 3: Transformation + Governance ──────
-- ── 3.1 Dynamic Tables
-- ── 3.2 Masking Policies
-- ── 3.3 Analyst Role & Grants

-- ── Phase 5: Semantic View + Search + Agents ──
-- ── 5.1 Semantic View
-- ── 5.2 Search Service
-- ── 5.3 Agents
```

Include every executed statement verbatim — CREATE, INSERT, CALL — with comments noting what each block does.

Structure the teardown script in reverse dependency order:
```sql
-- =============================================
-- {customer_name} Demo Environment Teardown
-- Generated: {date}
-- WARNING: This will permanently delete all demo data!
-- =============================================

-- Agents
DROP AGENT IF EXISTS {db}.{schema}.{company}_AGENT;
DROP AGENT IF EXISTS {db}.{schema}.{company}_{role}_AGENT;

-- Search Service
DROP CORTEX SEARCH SERVICE IF EXISTS {db}.{schema}.{search_service};

-- Semantic View
DROP SEMANTIC VIEW IF EXISTS {db}.{schema}.{semantic_view};

-- Database (removes all schemas, tables, DTs, policies)
DROP DATABASE IF EXISTS {db};

-- Warehouse (if created by the demo)
DROP WAREHOUSE IF EXISTS {wh};

-- Role (if created by the demo)
DROP ROLE IF EXISTS {customer}_ANALYST;
```

## Inputs

Collect or infer these during Phase 1. Prompt only for missing required values.

| Input | Required | Default | Description |
|---|---|---|---|
| Company / customer name | Yes | -- | Target company for the demo |
| data_size | No | `medium` | Controls row volume. `small` = quick iteration (~5K fact rows), `medium` = demo-ready (~50K-200K fact rows), `large` = stress-test scale (~500K+ fact rows). Also accepts a raw number to use as the fact-table row target directly. |

## Workflow Overview

```
Phase 1: Discovery
  Step 1.1  -> Locate source materials
  Step 1.2  -> Analyze documents
  Step 1.2b -> Disambiguate data domain (if multi-domain company)
  Step 1.3  -> Validate use case
  STOP      -> Discovery summary approved

Phase 2: Data Generation
  Step 2.1  -> Create database and schemas
  Step 2.2  -> Design RAW tables
  Step 2.3  -> Generate data (with coherence checks + configurable sizing)
  Step 2.4  -> Test RAW data quality (including agent-readiness check)
  STOP      -> Data quality validated

Phase 3: Transformation + Governance (unchanged)

Phase 4: ML (optional, unchanged)

Phase 5: Semantic View + Search + Agents
  Step 5.1a -> Propose semantic view design
  STOP      -> Semantic view proposal approved
  Step 5.1b -> Create semantic view
  Step 5.2  -> Create unstructured data + Search Service
  Step 5.3a -> Propose agents (general + role-scoped)
  STOP      -> Agent proposals approved
  Step 5.3b -> Create agents + test

Phase 6: React App (unchanged)

Phase 7: Architecture Diagrams (unchanged)
```

---

## Phase 1: Discovery & Use Case Definition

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

**Goal:** Build ML pipeline with model registry and feature store. Only if explicitly requested or the use case demands it (e.g., demand forecasting, churn prediction).

This phase uses Snowflake MLOps: Feature Store, Model Registry, and custom models (XGBoost, etc.). Do NOT use generic FORECAST() — use real ML with model registry for demo credibility.

Key tables to produce:
- `ML.TRAINING_DATA` — feature-engineered training set
- `ML.DEMAND_PREDICTIONS` (or similar) — model output with predictions + confidence intervals
- `ML.MODEL_PERFORMANCE_SUMMARY` — accuracy metrics (MAPE, MAE, correlation) by segment
- `ML.FEATURE_IMPORTANCE` — SHAP or feature importance scores

**MANDATORY STOPPING POINT**: Only proceed if user explicitly requests ML.

---

## Phase 5: Semantic View + Search Service + Agent

**Goal:** Create comprehensive semantic view, Cortex Search service, and Cortex Agent.

**Load** `references/ai-layer.md` for comprehensive DDL patterns covering semantic views, Cortex Search, and Cortex Agents. This reference contains the complete, up-to-date syntax derived from official Snowflake documentation.

### Step 5.1a: Propose semantic view design

**Goal:** Present a concrete semantic view proposal based on what insights the generated data can deliver, and get user buy-in before building it.

**Actions:**

1. Analyze the GOLD tables: scan column names, data types, row counts, and value distributions
2. Identify the **top 10-15 business questions** the data can answer well (e.g., "Revenue by region over time", "Top customers by lifetime value", "Product mix analysis")
3. Map these to a proposed semantic view structure:
   - Which tables become entities
   - Which columns become dimensions vs. facts
   - Which metrics to define (with aggregation logic)
   - Which relationships to declare
   - 4-6 sample VQRs that demonstrate the view's power

**Present to user:**

> **Proposed Semantic View: `{CUSTOMER}_ANALYTICS_SV`**
>
> Based on the data, this semantic view would enable questions like:
> - "{question 1}" — uses {table1} joined to {table2}
> - "{question 2}" — aggregates {metric} by {dimension}
> - ...
>
> **Entities:** {list with brief purpose}
> **Key metrics:** {list of 8-12 metrics}
> **Key dimensions:** {list of important dimensions}
> **Relationships:** {list of joins}
>
> Does this look right, or would you like to adjust the focus?

**MANDATORY STOPPING POINT**: Wait for the user to accept, modify, or redirect.

### Step 5.1b: Create semantic view

After approval, build the semantic view using the DDL patterns in `references/ai-layer.md`. Follow the existing checklist (all tables, all columns, synonyms, sample values, 20+ VQRs, etc.) but **scoped to the approved proposal**.

Use `SYSTEM$CREATE_SEMANTIC_VIEW_FROM_YAML` if the DDL syntax fails (known workaround from sample-org-generator learnings). Always compile-check first with `only_compile=true`.

Test with 2-3 VQRs via `call_cortex_analyst` before declaring success.

### Step 5.2: Create unstructured data + Search Service

Create unstructured content relevant to the specific use case. Match it to the demo narrative:
- **Senior living/healthcare**: Operations summaries, care quality reviews, competitive market reports, compliance updates
- **Customer 360**: Account manager notes, support ticket summaries, customer feedback
- **Financial**: Analyst commentary, earnings call highlights, risk assessments
- **Supply chain**: Vendor performance reviews, supply disruption alerts, warehouse audits
- **General**: A `NOTES` or `COMMENTS` text column in an existing table also counts

10-20 documents minimum, 300-800 words each, with specific numbers and actionable insights.

### Step 5.3a: Propose agents

**Goal:** Propose at least 2 Cortex Agents scoped to different audiences, and let the user confirm or adjust before creating.

**Actions:**

1. **General Analytics Agent** (always proposed):
   - Wired to the full semantic view
   - Broad system prompt: "You are an analytics assistant for {company_name}. You help business users explore {domain} data..."
   - 4 sample questions spanning different areas of the data
   - Audience: any business user or executive

2. **Role-Scoped Agent** (always proposed, at least 1):
   - Wired to the same semantic view but with a **narrower system prompt** focused on a specific job role identified during Discovery (Step 1.2b)
   - Examples:
     - **Portfolio Manager Agent** (fintech): Focuses on portfolio performance, client allocations, benchmark comparisons
     - **Store Operations Agent** (retail): Focuses on store-level KPIs, inventory, staffing
     - **Clinical Operations Agent** (healthcare): Focuses on patient throughput, LOS, provider utilization
   - 4 sample questions specific to that role's daily concerns
   - Audience: the specific job role

3. Optionally propose additional role-scoped agents if the data supports it.

**Present to user:**

> **Proposed Agents:**
>
> 1. **{Company} Analytics Agent** (general)
>    - Audience: Any business user
>    - Sample questions:
>      - "{q1}"
>      - "{q2}"
>      - "{q3}"
>      - "{q4}"
>
> 2. **{Company} {Role} Agent** (role-scoped)
>    - Audience: {job role}
>    - Focus: {specific domain focus}
>    - Sample questions:
>      - "{q1}"
>      - "{q2}"
>      - "{q3}"
>      - "{q4}"
>
> Would you like to proceed with these, adjust the focus, or add another agent?

**MANDATORY STOPPING POINT**: Wait for user confirmation.

### Step 5.3b: Create agents

After approval, create each agent using the DDL pattern from `references/ai-layer.md`.

For each agent:
1. Use `CREATE OR REPLACE AGENT` with the YAML specification pattern
2. Wire `cortex_analyst_text_to_sql` to the semantic view
3. Wire `cortex_search` to the search service (if created)
4. Include `data_to_chart`, `code_execution`, and `web_search` tools
5. **Include the approved sample questions** in the `sample_questions` block
6. Differentiate agents by:
   - **System prompt:** General agent is broad; role-scoped agent has domain-specific instructions, terminology, and guardrails
   - **Agent name:** `{DB}.{SCHEMA}.{COMPANY}_AGENT` (general) vs `{DB}.{SCHEMA}.{COMPANY}_{ROLE}_AGENT` (scoped)
   - **PROFILE color:** Use different brand colors for visual distinction in CoWork

Test each agent with 2-3 of its sample questions. Report results.

---

## Phase 6: React App

**Goal:** Deploy a branded React app to Snowflake App Runtime.

**Load** `references/react-app-patterns.md`.

### Step 6.1: Scaffold from template

Copy the template app from `/Users/khatzopoulos/Sara Lee Frozen Bakery/slfb-demand-app` to the customer's project folder. This template includes:
- Next.js 16 + React 19 + Tailwind v4 + shadcn/ui + Recharts + Vega-Lite
- SSE streaming chatbot with thought process, typewriter, chart rendering, chat history
- Tab-based SPA architecture
- Light/dark theme toggle
- Snowflake SDK connection helper
- app.yml for App Runtime deployment

### Step 6.2: Brand the app

Using web search, find:
- Customer's primary brand colors (typically 2-3 colors)
- Customer's logo (transparent PNG preferred)
- Download logo and save to `public/`

Update:
- `app/globals.css` — brand CSS variables (--brand-primary, --brand-nav-bg, --brand-gold)
- `lib/constants.ts` — APP_TITLE, LOGO_SRC, CHART_COLORS
- `public/` — logo file, favicon
- `app/layout.tsx` — metadata (title, description)

### Step 6.3: Customize tabs

2-4 tabs relevant to the use case. Common patterns:
- Dashboard (overview KPIs + charts)
- Forecast / Predictions (if ML)
- What-If Analysis (scenario simulation)
- Model Performance (if ML)
- Inventory / Supply Chain (if applicable)
- Customer Analytics (if customer-focused)

Each tab has a corresponding API route and tab component.

### Step 6.4: Update API routes

- `/api/agent/route.ts` — Update agent name, database references
- `/api/dashboard/route.ts` — Update SQL queries for customer's GOLD tables
- Other routes — Update table/column references

### Step 6.5: Deploy

```bash
cd "<project_folder>/<app_folder>" && snow app deploy --connection <active_connection>
```

Use whatever Snowflake connection is currently active. Verify the app loads at the returned URL.

**MANDATORY STOPPING POINT**: Verify app loads and chatbot works.

---

## Phase 7: Architecture Diagrams

**Goal:** Generate current-state and future-state HTML architecture diagrams.

**Load** `references/architecture-html.md`.

Create two self-contained HTML files:
1. `current-state-architecture.html` — Shows customer's current fragmented data landscape with pain points
2. `future-state-architecture.html` — Shows Snowflake-powered future state highlighting what was built

Use customer brand colors, accurate source system names, and realistic pain point callouts. Include stats bars and AI use case cards in the future state.

---

## Stopping Points Summary

- Phase 1.3: Discovery summary + data domain approved
- Phase 2.4: Data quality + agent-readiness validation reviewed
- Phase 4: ML confirmation (if applicable)
- Phase 5.1a: Semantic view proposal approved
- Phase 5.3a: Agent proposals approved
- Phase 6: App deployment verified
- Phase 7: Architecture diagrams reviewed

## Output

A complete demo environment consisting of:
1. Database with RAW → (SILVER) → GOLD → ML → ANALYTICS schemas
2. Realistic synthetic data (2-3 years, proper volume)
3. Dynamic Tables for all transformations
4. Masking policies on financial/PII columns across all layers
5. Analyst role with appropriate grants
6. Comprehensive semantic view with 20+ VQRs
7. Cortex Search service over unstructured content
8. General Cortex Agent + at least 1 role-scoped Cortex Agent, each with sample questions
9. Branded React app deployed to App Runtime
10. Current-state and future-state architecture HTML diagrams
11. **Setup SQL runbook:** `{customer}_demo_setup.sql` — reproducible setup script with every executed statement
12. **Teardown SQL:** `{customer}_demo_teardown.sql` — complete cleanup script, ready to run

Present file paths to the user at the end:
```
Files:
- Setup runbook:  {setup_path}
- Teardown:       {teardown_path}
```
