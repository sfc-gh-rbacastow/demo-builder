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
| Runtime | `local` (default) or `snowflake` (see detection below) |
| Artifact stage | `@<DB>.PUBLIC.ARTIFACTS` (created only when runtime = `snowflake`) |

## Runtime detection

Decide at intake whether demo-builder is running locally (CoCo Desktop / CoCo CLI on the user's machine) or hosted (CoCo in Snowsight, CoCo CLI `--cloud`, or a Workspace/automation sandbox).

**Primary signal:** the `Platform` line in the CoCo `<env>` block at the top of the conversation.
- `darwin` or `win32` → **local**
- `linux` → **snowflake** (cloud sandbox or Workspace; all hosted CoCo surfaces run on Linux containers)

If the platform is `linux` but the working directory is NOT under `/workspace` and no `SNOWBOTS_DESKTOP_SERVER` or similar desktop env var is set, treat it as **snowflake**. The reverse (linux + `/workspace` path + no desktop env) confirms it.

**Fallback:** if the signal is ambiguous (e.g. a user on Linux desktop), ask once at intake: "Are you running this locally or in Snowsight/a Workspace?" — this counts as part of STOP 1, not an extra stop.

Set `Runtime: local | snowflake` in `## Environment` of the demo spec.

## Artifact stage (hosted runs only)

When `Runtime: snowflake`, artifacts must be written to a Snowflake stage because there is no persistent local filesystem. At environment setup (Phase 0 or the start of Phase 2), create:

```sql
CREATE STAGE IF NOT EXISTS <DB>.PUBLIC.ARTIFACTS
  DIRECTORY = (ENABLE = TRUE)
  ENCRYPTION = (TYPE = 'SNOWFLAKE_SSE')
  COMMENT = 'demo-builder artifacts';
```

Log this to the SQL log under `-- Phase 0: Environment setup`.

Artifacts to upload at the end (final assembly):

| Subpath | Files |
|---|---|
| `/spec` | demo spec `.md` |
| `/sql` | SQL log, setup SQL, teardown SQL, test queries |
| `/research` | research brief `.md` (if produced) |
| `/architecture` | current-state + future-state HTML |
| `/app` | app source (zip or individual files) + deploy URL in a `.txt` |

Upload with: `PUT file://{workdir}/{file} @<DB>.PUBLIC.ARTIFACTS/{subpath}/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;`

After uploading, run `LIST @<DB>.PUBLIC.ARTIFACTS;` and show the paths in the final summary.

**Teardown:** for scratch builds, `DROP STAGE IF EXISTS <DB>.PUBLIC.ARTIFACTS;` goes in the teardown runbook. For BYO, the teardown drops the stage only if demo-builder created it (check the spec: if `Artifact stage` was written by intake, it was created by demo-builder).

**Local runs:** artifacts stay in `{workdir}` as today. Optionally mention in the final summary that `PUT ... @<DB>.PUBLIC.ARTIFACTS/` is available if the user wants to persist them, but don't require it.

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
