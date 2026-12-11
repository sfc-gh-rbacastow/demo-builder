# demo-builder Conventions and Defaults

Every phase uses these when the demo spec does not say otherwise. A phase that falls back to a default records "defaulted" in its outputs instead of asking.

## Environment defaults

| Item | Default |
|---|---|
| Database | `<CUSTOMER>_DEMO` |
| Warehouse | `<CUSTOMER>_WH`, MEDIUM, `AUTO_SUSPEND = 120`, `AUTO_RESUME = TRUE` |
| Standard RBAC | ON. Database roles `<DB>.<SCHEMA>_R/_RW/_DDL` per data schema; two functional roles `<DB>_ANALYST` (`_R`) and `<DB>_ENGINEER` (`_RW`), each granted only to SYSADMIN and the current user; `_DDL` goes to the owner role (`build-rbac`) |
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

**Snowhouse path needs `local`.** It reaches Snowhouse through `snow sql -c snowhouse` on the SE's machine, which hosted runtimes can't do. On `snowflake`, don't offer the Snowhouse path at intake.

## Artifact stage (all runtimes)

The ARTIFACTS stage is created on **every runtime** because file-first execution (see `execution-rules.md`) uses it to run large SQL via `EXECUTE IMMEDIATE FROM`. On hosted runtimes it also provides persistent artifact storage.

After the database exists (Phase 2.1 on scratch, or already present on BYO), create:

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
| `/architecture` | `demo-architecture.html` |
| `/storyline` | `{customer}_demo_storyline.md` |
| `/app` | app source (zip or individual files) + deploy URL in a `.txt` |

Upload with: `PUT file://{workdir}/{file} @<DB>.PUBLIC.ARTIFACTS/{subpath}/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;`

After uploading, run `LIST @<DB>.PUBLIC.ARTIFACTS;` and show the paths in the final summary.

**Teardown:** for scratch builds, `DROP STAGE IF EXISTS <DB>.PUBLIC.ARTIFACTS;` goes in the teardown runbook. For BYO, the teardown drops the stage only if demo-builder created it (check the spec: if `Artifact stage` was written by intake, it was created by demo-builder).

**Local runs:** the stage is used for file-first SQL execution (large DDL) on all runtimes. On local runs, final artifacts also remain in `{workdir}`. On hosted runs, they are uploaded to the stage for persistence.

## Schemas

Always `GOLD` and `ANALYTICS`. `RAW` and `SILVER` only if Full data pipeline is ticked; `ML` only if ML.

## GOLD build: two mutually exclusive paths

- **Default, GOLD-direct (pipeline OFF):** Phase 2 creates and loads GOLD tables directly. No RAW or SILVER schema exists. Phase 3 skips 3.1-3.2.
- **Full data pipeline ON (RAW→SILVER→GOLD):** Phase 2 creates and loads only RAW (plus the SILVER schema) and never creates any object in GOLD. Phase 3 builds SILVER Dynamic Tables (cleaning: dedup, NULL handling, casts, derived columns) in 3.1, then GOLD Dynamic Tables in 3.2.

Never both.

## Naming

- Default: `GOLD.DIM_<ENTITY>`, `GOLD.FACT_<PROCESS>`, optional `GOLD.AGG_<GRAIN>_<SUBJECT>`
- Pipeline: source-shaped `RAW.<SOURCE_NAME>_<TABLE_NAME>`; SILVER DTs clean and cast; GOLD DTs keep the `DIM_` / `FACT_` / `AGG_` names
- Semantic view: `<CUSTOMER>_ANALYTICS_SV`; agents: `<COMPANY>_AGENT`, `<COMPANY>_<ROLE>_AGENT`
- Always declare PRIMARY KEY and FOREIGN KEY constraints.

## RBAC

Standard RBAC (`build-rbac`, Phase 2b) is its own component, independent of masking.

- Access roles are database roles, one set per data schema (GOLD, ANALYTICS, plus RAW/SILVER/ML when they exist): `<S>_R` (USAGE + SELECT on all and future tables, views, Dynamic Tables), `<S>_RW` (`_R` + DML), `<S>_DDL` (`_RW` + CREATE objects). They nest R → RW → DDL.
- Functional roles are two account roles named after the database: `<DB>_ANALYST` (`_R` on GOLD/ANALYTICS/ML, never RAW or SILVER) and `<DB>_ENGINEER` (`_RW` on every schema). They are never granted to each other; each is granted only to SYSADMIN and the current user.
- The owner role (the role running the build, normally SYSADMIN or ACCOUNTADMIN; recorded as `Owner role` in `## Environment`) holds every `_DDL` database role, creates and owns every object, and applies tags and policies.
- No phase other than `build-rbac` creates roles. Later phases only grant their new AI objects to `<DB>_ANALYST` and `<DB>_ENGINEER`.
- Role tests always run with `USE SECONDARY ROLES NONE`.

## Governance

Tag-based governance (Phase 2c, `build-governance`) is ON by default. Selecting it at intake auto-selects Standard RBAC. On the scratch path, generate-data always includes PII columns, financial columns, and a REGION row-filter dimension when Governance is on (which it is by default). On the BYO path, governance tags only the columns detected as PII or financial in the user's existing tables — it never creates fake PII in the user's database.

- All objects live in `<DB>.GOVERNANCE`: tags (`PII_TYPE`, `SENSITIVITY`, `ROW_FILTER_KEY`), masking policies, row access policy, mapping table.
- **Masking is tag-based:** policies are attached to tags, not to individual columns. Tagging a column auto-applies the matching policy. All policies use `IS_ROLE_IN_SESSION`, never `CURRENT_ROLE() = 'ACCOUNTADMIN'`.
- **Row access is direct-attach:** the `ROW_FILTER_KEY` tag identifies which tables carry the filter dimension; governance uses the tag inventory to find them and attaches the row access policy to each table directly (not via the tag).
- **No entitlement roles.** Policies check roles directly with `IS_ROLE_IN_SESSION`: owner role (SYSADMIN and above) unmasked/all rows; `{DB}_ANALYST` masked/all rows; `{DB}_ENGINEER` masked/filtered via the mapping table.
- APPLY TAG / APPLY MASKING POLICY / APPLY ROW ACCESS POLICY go to the admin role only.
- When Governance is on, generate-data must include PII columns, financial columns, and a REGION row-filter dimension.
- The demo proof query — same SQL run as the owner role, ANALYST, ENGINEER — shows three different results. It goes in the final summary and as a suggested demo question.

## Test tiers (`data-testing.md`)

- `full` (default): the whole checklist, 20+ queries
- `core` (opt-down): the ~10-query core block

## SQL logging

Log every SQL statement executed. Each phase appends to `{workdir}/{customer}_sql_log.sql` under a `-- Phase N: <name>` header (see `sql-runbook.md`).
