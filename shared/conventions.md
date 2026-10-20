# demo-builder Conventions and Defaults

Every phase uses these when the demo spec does not say otherwise. A phase that falls back to a default records "defaulted" in its outputs instead of asking.

## Environment defaults

| Item | Default |
|---|---|
| Database | `<CUSTOMER>_DEMO` |
| Warehouse | `<CUSTOMER>_WH`, MEDIUM, `AUTO_SUSPEND = 120`, `AUTO_RESUME = TRUE` |
| Analyst role | `<CUSTOMER>_ANALYST`, granted to ACCOUNTADMIN and the current user |
| Workdir | `./<customer>_demo` |
| History | 3 years |
| Data size | `medium` |
| Personas | Analyst + Executive (from research when available) |
| Role-scoped agent persona | first non-analyst persona |
| Brand colors | from research/website; fallback Snowflake blue `#29B5E8` |
| App title | `<Company> Demo` |
| App tabs | Chat + Dashboard + the template defaults |
| Search doc types | 2-3 inferred from the domain (e.g. policies, reports) |

## Schemas

Always `GOLD` and `ANALYTICS`. `RAW` only if RAW→GOLD transforms; `SILVER` only if transforms and SILVER; `ML` only if ML.

## GOLD build: two mutually exclusive paths

- **Default, GOLD-direct (transforms OFF):** Phase 2 creates and loads GOLD tables directly. No RAW or SILVER schema exists. Phase 3 skips 3.1-3.2.
- **Transforms ON (RAW→[SILVER]→GOLD):** Phase 2 creates and loads only RAW (plus the SILVER schema if ticked) and never creates any object in GOLD. Phase 3 builds GOLD only through Dynamic Tables.

Never both.

## Naming

- Default: `GOLD.DIM_<ENTITY>`, `GOLD.FACT_<PROCESS>`, optional `GOLD.AGG_<GRAIN>_<SUBJECT>`
- Transforms: source-shaped `RAW.<SOURCE_NAME>_<TABLE_NAME>`; GOLD Dynamic Tables keep the `DIM_` / `FACT_` / `AGG_` names
- Semantic view: `<CUSTOMER>_ANALYTICS_SV`; agents: `<COMPANY>_AGENT`, `<COMPANY>_<ROLE>_AGENT`
- Always declare PRIMARY KEY and FOREIGN KEY constraints.

## Governance

Financial masking (cost, margin, pricing) and the analyst role are on for every scratch build. PII masking only if ticked or PII columns were generated. Policies go on GOLD, plus RAW and SILVER when those layers exist, applied after the Dynamic Tables are final.

## Test tiers (`data-testing.md`)

- `full` (default): the whole checklist, 20+ queries
- `core` (opt-down): the ~10-query core block

## SQL logging

Log every SQL statement executed. Each phase appends to `{workdir}/{customer}_sql_log.sql` under a `-- Phase N: <name>` header (see `sql-runbook.md`).
