---
name: build-rbac
description: "Child of demo-builder (Phase 2b, optional). Build standard Snowflake RBAC for a demo database: database roles as access roles per schema (<SCHEMA>_R, _RW, _DDL) in an R→RW→DDL hierarchy, two account functional roles {DB}_ANALYST (_R) and {DB}_ENGINEER (_RW) granted only to SYSADMIN, and _DDL to the owner role. Works on scratch and BYO, with or without governance. Runs standalone given a demo spec .md path. Triggers: demo RBAC, demo roles, access roles, functional roles, database roles for demo, role hierarchy demo."
parent_skill: demo-builder
---

Requires: spec `## Intake` (Standard RBAC ticked, Path, ML/transforms/SILVER flags), `## Environment` (Database, Schemas, Warehouse). Scratch: the data schemas exist (`### Phase 2: Data generation` done). BYO: `### Phase 0: BYO introspection` done.
Produces: access database roles per data schema (`_R` → `_RW` → `_DDL`), functional roles `{DB}_ANALYST` and `{DB}_ENGINEER` (each granted only to SYSADMIN and the current user), `_DDL` granted to the owner role, warehouse grants. Writes `### Phase 2b: Standard RBAC` and appends `-- Phase 2b` SQL to the log.
Standalone: point me at a demo spec .md. Re-running is safe (every statement is `IF NOT EXISTS` or an idempotent GRANT).

# Build RBAC (demo-builder Phase 2b)

**Runs if "Standard RBAC" is ticked at intake** (default ON). It does not depend on governance; Phase 2c policies check these same roles directly (owner role unmasked/all rows, ANALYST masked/all rows, ENGINEER masked/filtered rows), so no extra roles are needed.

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

### Step 2b.3: Functional roles (account roles) and owner

`{DB}` is the spec's Database (e.g. `ACME_DEMO` → `ACME_DEMO_ANALYST`). On BYO with several databases, use the first database for the role names and grant access roles from every database. `<OWNER_ROLE>` is the role running the build (`SELECT CURRENT_ROLE()`; normally SYSADMIN or ACCOUNTADMIN); it owns every object. Record it in `## Environment` → `Owner role`.

| Role | Access roles | Warehouse |
|---|---|---|
| `{DB}_ANALYST` | `GOLD_R`, `ANALYTICS_R`, `ML_R` (if ML). Never RAW or SILVER. BYO: `_R` on every source schema | USAGE |
| `{DB}_ENGINEER` | `_RW` on every schema that exists (RAW, SILVER, GOLD, ML, ANALYTICS). BYO: `_RW` on source schemas | USAGE |
| `<OWNER_ROLE>` | `_DDL` on every schema (BYO: only the AI-object schema) | (already has it) |

Only two functional roles. **Never grant one functional role to the other.** Grant each to `SYSADMIN` and to the current user (`SELECT CURRENT_USER()`), nothing else. If `<OWNER_ROLE>` is a custom role, make sure it rolls up to SYSADMIN.

### Step 2b.4: Verify

Run the RBAC checks in `../shared/verification.md` (roles exist, access matrix). Test each role in its own statement batch with `USE SECONDARY ROLES NONE`; otherwise the user's secondary roles (often ACCOUNTADMIN) make every test pass. Run the tests one at a time, never as parallel tool calls: they share one session and a parallel `USE ROLE` changes the role under the other call. End with `USE ROLE <OWNER_ROLE>; USE SECONDARY ROLES ALL;`.

## Outputs (write to `### Phase 2b: Standard RBAC`)

- Status: done / failed / skipped
- Objects: the database roles (FQNs), the two functional roles, and the owner role
- Notes: schemas covered, access-matrix result (pass/fail per role and schema), anything defaulted

## Troubleshooting

- `does not exist or not authorized` on a database role grant: the role needs `USAGE ON DATABASE` granted to the database role itself, not only to the account role.
- BYO schema with `MANAGED ACCESS`: only the schema owner (or a role with MANAGE GRANTS) can grant on its objects. Run as that owner or skip the schema and note it.
- A table created before Step 2b.2 is not readable: the `ALL ... IN SCHEMA` grant must be run in addition to the `FUTURE` grant.
