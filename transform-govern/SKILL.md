---
name: transform-govern
description: "Child of demo-builder (Phase 3). Always runs on scratch builds: builds GOLD via Dynamic Tables only when RAW→GOLD transforms is ticked, then applies masking policies and tests GOLD. Roles come from build-rbac (Phase 2b). Runs standalone given a demo spec .md path. Triggers: demo governance, demo masking, demo dynamic tables, test demo gold layer."
parent_skill: demo-builder
---

Requires: spec `## Intake`, `## Environment`, `### Phase 2: Data generation` outputs; with transforms ON, also Phase 2 RAW tests passed.
Produces: transforms ON: SILVER DTs (if ticked) and GOLD DTs with `scheduling_state` ACTIVE. Both paths: masking policies, GOLD test results. Creates no roles; masking tests use `{DB}_ANALYST` from Phase 2b when Standard RBAC ran. Writes `### Phase 3: Transform & govern` and appends `-- Phase 3` SQL to the log.
Standalone: point me at a demo spec .md.

# Transform + Govern (demo-builder Phase 3)

**Always runs (scratch path); Steps 3.1-3.2 only if RAW→GOLD transforms.** Masking (3.3) and GOLD tests (3.4) run on every scratch build.

## GOLD build rule (mutually exclusive paths)

- **Default, GOLD-direct (transforms OFF):** generate-data creates and loads the GOLD tables directly. transform-govern skips 3.1-3.2 and runs masking + GOLD tests.
- **Transforms ON (RAW→[SILVER]→GOLD):** generate-data creates ONLY RAW (plus the SILVER schema if ticked) and must NOT create, pre-create or load any GOLD table. transform-govern builds GOLD exclusively via Dynamic Tables (3.1 SILVER if ticked, 3.2 GOLD DTs), then runs masking + GOLD tests.
- **Both paths:** masking (financial always, PII if ticked or detected) and the GOLD tests apply to GOLD; with transforms ON, masking also covers RAW and SILVER, applied after the DTs are final.

**Goal:** Apply masking and test GOLD on every scratch build. Steps 3.1-3.2 (SILVER and GOLD Dynamic Tables) run only when RAW→GOLD transforms is ticked. On the default path, the GOLD tables already exist from generate-data Steps 2.2-2.3.

**Load** `references/governance-patterns.md` for masking policy patterns.

Read the transforms, SILVER and PII flags and the test tier from `## Intake`, and Phase 2's tables from `### Phase 2: Data generation`.

**Guard (transforms ON):** before Step 3.1, run `SHOW TABLES IN SCHEMA <DB>.GOLD`. If any row has `is_dynamic = 'N'` (a plain table, not a Dynamic Table), stop and report it; do not build over it.

### Step 3.1: SILVER (only if transforms AND SILVER selected)

Skip unless both RAW→GOLD transforms and SILVER were ticked at intake (default OFF). Synthetic data is usually clean, so SILVER mainly matters when the demo story is about cleaning:
- Deduplication, NULL handling, type casting
- Derived columns (e.g., qty_available = qty_on_hand - qty_allocated)
- Data quality filters (e.g., WHERE qty >= 0)
- Calendar/date dimension enrichment

### Step 3.2: Build GOLD Dynamic Tables (only if transforms selected)

**Default path:** skip this step. The GOLD tables were created directly in generate-data Steps 2.2-2.3.

**Transforms path:** build GOLD from RAW (or SILVER) with Dynamic Tables:
- `lag = '1 hour'` (demo-appropriate refresh)
- `refresh_mode = 'AUTO'` (let Snowflake choose incremental vs full)
- `warehouse = <CUSTOMER>_WH`

GOLD layer should produce:
- **Dimension tables**: DIM_CUSTOMER, DIM_PRODUCT, DIM_DATE, DIM_WAREHOUSE, etc.
- **Fact tables**: FACT_SALES, FACT_ORDERS, FACT_INVENTORY, etc. with computed metrics (margins, net revenue, etc.)
- **Aggregate tables**: Weekly/monthly rollups if useful for the semantic view

### Step 3.3: Masking policies

Roles are not created here. Standard RBAC (Phase 2b, `../build-rbac/SKILL.md`) owns all role creation; its future grants already cover the Dynamic Tables built in 3.2.

Create masking policies for financial columns (cost, margin, pricing) on every build. Add PII masking (email, phone, SSN) only if "PII masking" was ticked at intake or PII columns were generated. Apply the policies to the GOLD tables, plus RAW and SILVER when those layers exist. On the transforms path, apply them only after the GOLD Dynamic Tables are final. See `references/governance-patterns.md` for templates.

### Step 3.4: Test GOLD layer (always runs)

**Load** `../shared/data-testing.md`. The GOLD layer is what the semantic view and agent will query. If the data is wrong here, the entire demo breaks.

Use the test tier selected at intake (full by default; core if "Full data-test suite" was unticked).
- **Default path:** this is the only data-test pass. Run the selected tier of `../shared/data-testing.md` against the GOLD tables now, including the distribution, referential-integrity, time-series, business-logic, volume and agent-readiness tests listed in generate-data Step 2.4.
- **Transforms path:** reuse the Step 2.4 query set (path in `### Phase 2` outputs) against GOLD instead of re-deriving it.

Verify on either path:
- Computed metrics (margins, aggregates, rates) are mathematically correct
- Masking works: query as `{DB}_ANALYST` (with `USE SECONDARY ROLES NONE`), confirm NULLs on masked columns. If Standard RBAC was not ticked, note that the role test was skipped.
- All planned VQR queries return sensible results against GOLD BEFORE creating the semantic view
- JOINs between GOLD fact and dimension tables produce correct, non-duplicated results

Transforms path only:
- All DTs refresh successfully (`scheduling_state = ACTIVE`)
- Row counts propagate logically from RAW to GOLD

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
- Masking policies created, with the columns they cover
- GOLD test results summary (tier used)
