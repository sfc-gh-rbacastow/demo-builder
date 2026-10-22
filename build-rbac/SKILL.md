---
name: build-rbac
description: "Child of demo-builder (Phase 2b, optional). Build standard Snowflake RBAC for a demo database: database roles as access roles per schema (<SCHEMA>_R, _RW, _DDL) and account functional roles {DB}_ANALYST, {DB}_ENGINEER, {DB}_ADMIN built from them, rolled up to SYSADMIN. Works on scratch and BYO, with or without governance. Runs standalone given a demo spec .md path. Triggers: demo RBAC, demo roles, access roles, functional roles, database roles for demo, role hierarchy demo."
parent_skill: demo-builder
---

Requires: spec `## Intake` (Standard RBAC ticked, Path, ML/transforms/SILVER flags), `## Environment` (Database, Schemas, Warehouse). Scratch: the data schemas exist (`### Phase 2: Data generation` done). BYO: `### Phase 0: BYO introspection` done.
Produces: access database roles per data schema, functional roles `{DB}_ANALYST`, `{DB}_ENGINEER`, `{DB}_ADMIN`, warehouse grants, role hierarchy to SYSADMIN, grants to the current user. Writes `### Phase 2b: Standard RBAC` and appends `-- Phase 2b` SQL to the log.
Standalone: point me at a demo spec .md. Re-running is safe (every statement is `IF NOT EXISTS` or an idempotent GRANT).

# Build RBAC (demo-builder Phase 2b)

**Runs if "Standard RBAC" is ticked at intake** (default ON). It does not depend on masking or any governance step; the functional roles are built so governance can layer on later: ADMIN gets full rights, ANALYST and ENGINEER are read-oriented on curated data and never see RAW/SILVER directly. When Phase 3 adds masking policies, ANALYST sees masked values with no role changes needed.

**When:** scratch, right after Phase 2 (schemas exist, before Phase 3 builds Dynamic Tables). BYO, right after Phase 0. Future grants mean objects created by later phases (Dynamic Tables, ML tables, semantic views, search services, agents) are covered without re-running this phase.

**Load** `references/rbac-patterns.md` for the exact SQL.

Log every statement to the SQL log under `-- ── Phase 2b: Standard RBAC ── start: <ISO> ──` … `end: <ISO>` (see `../shared/sql-runbook.md` § Phase timing).

### Step 2b.1: Decide the schemas

Data schemas come from `## Environment` → `Schemas`:
- Scratch: `GOLD`, `ANALYTICS`, plus `RAW` and `SILVER` when they exist, plus `ML` when ML is ticked. If ML is ticked and `<DB>.ML` does not exist yet, create it now (`CREATE SCHEMA IF NOT EXISTS <DB>.ML`) so its roles and future grants are in place before Phase 4.
- BYO: every source schema the demo reads (from `### Phase 0`), plus the schema that will hold the demo's AI objects. Skip `INFORMATION_SCHEMA` and `PUBLIC` unless the demo uses it.

### Step 2b.2: Access roles (database roles, one set per schema)

For each schema `<S>` create, in the demo database:

| Database role | Privileges |
|---|---|
| `<DB>.<S>_R` | USAGE on database and schema; SELECT on all + future tables, views, dynamic tables (and, in the AI schema, SELECT/REFERENCES on future semantic views, USAGE on future Cortex Search services and agents) |
| `<DB>.<S>_RW` | `<S>_R` + INSERT, UPDATE, DELETE, TRUNCATE on all + future tables |
| `<DB>.<S>_DDL` | `<S>_RW` + CREATE TABLE, VIEW, DYNAMIC TABLE, SEQUENCE, FUNCTION, PROCEDURE, STAGE, FILE FORMAT, TASK, STREAM on the schema (AI schema adds SEMANTIC VIEW, CORTEX SEARCH SERVICE, AGENT) |

Roles nest: `_R` → `_RW` → `_DDL`.

### Step 2b.3: Functional roles (account roles)

`{DB}` is the spec's Database (e.g. `ACME_DEMO` → `ACME_DEMO_ANALYST`). On BYO with several databases, use the first database for the role names and grant access roles from every database.

| Functional role | Access roles | Warehouse |
|---|---|---|
| `{DB}_ANALYST` | `GOLD_R`, `ANALYTICS_R`, `ML_R` (if ML). Never RAW or SILVER. BYO: `_R` on every source schema | USAGE |
| `{DB}_ENGINEER` | inherits `{DB}_ANALYST`; `RAW_DDL`, `SILVER_DDL`, `GOLD_DDL`, `ML_DDL` (whichever exist). BYO: `_RW` on source schemas | USAGE |
| `{DB}_ADMIN` | inherits `{DB}_ENGINEER`; `ANALYTICS_DDL` and `_DDL` on every schema | USAGE, OPERATE |

Hierarchy: `{DB}_ANALYST` → `{DB}_ENGINEER` → `{DB}_ADMIN` → `SYSADMIN`. Grant all three functional roles to the current user (`SELECT CURRENT_USER()`).

### Step 2b.4: Verify

Run the RBAC checks in `../shared/verification.md` (roles exist, access matrix). Test each role in its own statement batch with `USE SECONDARY ROLES NONE`; otherwise the user's secondary roles (often ACCOUNTADMIN) make every test pass. Run the tests one at a time, never as parallel tool calls: they share one session and a parallel `USE ROLE` changes the role under the other call. End with `USE ROLE ACCOUNTADMIN; USE SECONDARY ROLES ALL;`.

## Outputs (write to `### Phase 2b: Standard RBAC`)

- Status: done / failed / skipped
- Objects: the database roles (FQNs) and the three functional roles
- Notes: schemas covered, access-matrix result (pass/fail per role and schema), anything defaulted

## Troubleshooting

- `does not exist or not authorized` on a database role grant: the role needs `USAGE ON DATABASE` granted to the database role itself, not only to the account role.
- BYO schema with `MANAGED ACCESS`: only the schema owner (or a role with MANAGE GRANTS) can grant on its objects. Run as that owner or skip the schema and note it.
- A table created before Step 2b.2 is not readable: the `ALL ... IN SCHEMA` grant must be run in addition to the `FUTURE` grant.
