---
name: transform-govern
description: "Child of demo-builder (Phase 3). Always runs on scratch builds: builds SILVER and GOLD via Dynamic Tables only when Full data pipeline is ticked, then tests GOLD. No masking or governance — that is Phase 2c (build-governance). Runs standalone given a demo spec .md path. Triggers: demo dynamic tables, test demo gold layer, transform gold layer."
parent_skill: demo-builder
---

Requires: spec `## Intake`, `## Environment`, `### Phase 2: Data generation` outputs; with pipeline ON, also Phase 2 RAW tests passed.
Produces: pipeline ON: SILVER DTs (cleaning) and GOLD DTs with `scheduling_state` ACTIVE. Both paths: GOLD test results. Creates no roles or policies; governance (Phase 2c) owns all tag/masking/row-access work. Writes `### Phase 3: Transform & govern` and appends `-- Phase 3` SQL to the log.
Standalone: point me at a demo spec .md.

# Transform + Govern (demo-builder Phase 3)

**Always runs (scratch path); Steps 3.1-3.2 only if Full data pipeline.** GOLD tests (3.3) run on every scratch build. Masking and governance are handled by Phase 2c (build-governance), not here.

## GOLD build rule (mutually exclusive paths)

- **Default, GOLD-direct (pipeline OFF):** generate-data creates and loads the GOLD tables directly. transform-govern skips 3.1-3.2 and runs GOLD tests.
- **Full data pipeline ON (RAW→SILVER→GOLD):** generate-data creates ONLY RAW and must NOT create, pre-create or load any GOLD or SILVER table. transform-govern builds SILVER Dynamic Tables in 3.1 (cleaning: dedup, NULL handling, casts, derived columns), then GOLD Dynamic Tables in 3.2.
- **Both paths:** GOLD tests run after GOLD exists. If Governance (Phase 2c) is selected, it runs between GOLD creation and GOLD tests — the orchestrator handles the ordering.

**Goal:** Build GOLD (via Dynamic Tables when pipeline ON) and test it. Steps 3.1-3.2 (SILVER and GOLD Dynamic Tables) run only when Full data pipeline is ticked. On the default path, the GOLD tables already exist from generate-data Steps 2.2-2.3.

Read the pipeline flag and the test tier from `## Intake`, and Phase 2's tables from `### Phase 2: Data generation`.

**Guard (pipeline ON):** before Step 3.1, run `SHOW TABLES IN SCHEMA <DB>.GOLD`. If any row has `is_dynamic = 'N'` (a plain table, not a Dynamic Table), stop and report it; do not build over it.

**SQL rules (`../shared/execution-rules.md` § 8-10):** compile every DT statement first; qualify every column with a table alias in joins; every DT selects from a real RAW/SILVER base table; seed/lookup/generator-only data uses CREATE TABLE AS, not a DT. Never re-run a failed statement unchanged.

### Step 3.1: SILVER Dynamic Tables (only if Full data pipeline)

Skip unless Full data pipeline is ticked. SILVER Dynamic Tables clean and standardize the RAW data:
- Deduplication, NULL handling, type casting
- Derived columns (e.g., qty_available = qty_on_hand - qty_allocated)
- Data quality filters (e.g., WHERE qty >= 0)
- Calendar/date dimension enrichment

### Step 3.2: Build GOLD Dynamic Tables (only if Full data pipeline)

**Default path:** skip this step. The GOLD tables were created directly in generate-data Steps 2.2-2.3.

**Pipeline path:** build GOLD from SILVER with Dynamic Tables:
- `lag = '1 hour'` (demo-appropriate refresh)
- `refresh_mode = 'AUTO'` (let Snowflake choose incremental vs full)
- `warehouse = <CUSTOMER>_WH`

GOLD layer should produce:
- **Dimension tables**: DIM_CUSTOMER, DIM_PRODUCT, DIM_DATE, DIM_WAREHOUSE, etc.
- **Fact tables**: FACT_SALES, FACT_ORDERS, FACT_INVENTORY, etc. with computed metrics (margins, net revenue, etc.)
- **Aggregate tables**: Weekly/monthly rollups if useful for the semantic view

Snowhouse path: GOLD keeps the customer's real table and column names mirrored in RAW (`generate-data/SKILL.md` § Step 2.2), not DIM_/FACT_ names.

### Step 3.3: Test GOLD layer (always runs)

**Load** `../shared/data-testing.md`. The GOLD layer is what the semantic view and agent will query. If the data is wrong here, the entire demo breaks.

Use the test tier selected at intake (full by default; core if "Full data-test suite" was unticked).
- **Default path:** this is the only data-test pass. Run the selected tier of `../shared/data-testing.md` against the GOLD tables now, including the distribution, referential-integrity, time-series, business-logic, volume and agent-readiness tests listed in generate-data Step 2.4.
- **Pipeline path:** reuse the Step 2.4 query set (path in `### Phase 2` outputs) against GOLD instead of re-deriving it.

Verify on either path:
- Computed metrics (margins, aggregates, rates) are mathematically correct
- All planned VQR queries return sensible results against GOLD BEFORE creating the semantic view
- JOINs between GOLD fact and dimension tables produce correct, non-duplicated results

Pipeline path only:
- All DTs refresh successfully (`scheduling_state = ACTIVE`)
- Row counts propagate logically from RAW → SILVER → GOLD

Show the results inline and continue. If a test fails, fix and re-test; do not proceed to Phase 5 until GOLD data is validated.

## Troubleshooting

### Dynamic Table refresh stuck
1. `SELECT * FROM TABLE(INFORMATION_SCHEMA.DYNAMIC_TABLE_REFRESH_HISTORY(NAME => '<TABLE>'))` shows refresh errors.
2. `SHOW DYNAMIC TABLES LIKE '<TABLE>' IN SCHEMA <DB>.<SCHEMA>` and confirm `scheduling_state = 'ACTIVE'`.
3. Upstream DTs must refresh first; check the whole chain.
4. The warehouse must be running and the role needs USAGE on it.

## Outputs (write to `### Phase 3: Transform & govern`)

- Status: done / failed
- Dynamic Tables (FQNs, scheduling_state) or "none (GOLD-direct)"
- GOLD test results summary (tier used)
- Notes: governance (tags, masking, row access) is handled by Phase 2c if selected
