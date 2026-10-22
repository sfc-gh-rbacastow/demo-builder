# SQL Runbook Templates

Every phase appends each statement it executes to `{workdir}/{customer}_sql_log.sql` under a header `-- Phase N: <name>` (Phase 0 BYO introspection through Phase 7 demo app). No phase relies on conversation memory for the log. When the workflow completes (or the user stops), the orchestrator assembles two files from that log, in phase order:

## Phase timing

Every phase header in the SQL log must include start and end timestamps for run-time comparison across demos:

```sql
-- ── Phase 2: Data generation ── start: 2026-10-22T14:03:12Z ──

... SQL statements ...

-- ── Phase 2: Data generation ── end: 2026-10-22T14:05:47Z ──
```

Every phase gets this format. The main session writes both the start and end lines.

1. **`{customer}_demo_setup.sql`** — every CREATE, INSERT, CALL in execution order with section headers. Safe to re-run from scratch.
2. **`{customer}_demo_teardown.sql`** — DROP statements in reverse dependency order. Uncommented and ready to run.

For the BYO path, the setup runbook contains only Phase 5+ objects, and the teardown **must not** drop the user's existing databases. Drop only objects the demo created (agents, search services, semantic views, any demo schema, and the Phase 2b functional and database roles).

## Setup template

```sql
-- =============================================
-- {customer_name} Demo Environment Setup
-- Generated: {date}
-- Skill: demo-builder
-- Path: {scratch | byo}
-- Runtime: {local | snowflake}
-- =============================================

-- ── Phase 0: Environment setup ────────────────
-- ── Artifact stage (snowflake runtime only)
-- CREATE STAGE IF NOT EXISTS {db}.PUBLIC.ARTIFACTS ...

-- ── Phase 2: Data Environment (scratch) ───────
-- ── 2.1 Database & Schemas
-- ── 2.2 Tables (DDL with PK/FK constraints; GOLD by default, RAW if pipeline)
-- ── 2.3 Dimension Data (INSERT)
-- ── 2.3 Fact Data (INSERT)

-- ── Phase 2b: Standard RBAC (if ticked; BYO runs it after Phase 0)
-- ── 2b.2 Access database roles per schema (<S>_R, <S>_RW, <S>_DDL) + future grants
-- ── 2b.3 Functional roles (<DB>_ANALYST/_ENGINEER/_ADMIN), warehouse, SYSADMIN, current user

-- ── Phase 2c: Governance (if ticked; requires RBAC)
-- ── 2c.1 GOVERNANCE schema, tags, masking policies, row access policy, mapping table, entitlement roles
-- ── 2c.2 Tag PII and sensitive columns (auto-applies masking)
-- ── 2c.3 Tag filter columns, populate mapping table, attach row access policy

-- ── Phase 3: Transformation + Tests (scratch)
-- ── 3.1 SILVER Dynamic Tables (only if Full data pipeline)
-- ── 3.2 GOLD Dynamic Tables (only if Full data pipeline)
-- ── 3.3 GOLD tests

-- ── Phase 5: Semantic View + Search + Agents ──
-- ── 5.1 Semantic View
-- ── 5.2 Search Service
-- ── 5.3 Agents
-- ── 5.4 AI object grants to <DB>_ANALYST (if Standard RBAC)
```

Include every executed statement verbatim, with comments noting what each block does.

## Teardown template

```sql
-- =============================================
-- {customer_name} Demo Environment Teardown
-- Generated: {date}
-- WARNING: This will permanently delete demo objects!
-- =============================================

-- Agents
DROP AGENT IF EXISTS {db}.{schema}.{company}_AGENT;
DROP AGENT IF EXISTS {db}.{schema}.{company}_{role}_AGENT;

-- Search Service
DROP CORTEX SEARCH SERVICE IF EXISTS {db}.{schema}.{search_service};

-- Semantic View
DROP SEMANTIC VIEW IF EXISTS {db}.{schema}.{semantic_view};

-- Standard RBAC (if Phase 2b ran) — both paths, before any DROP DATABASE.
-- 1. Revoke functional roles from users
REVOKE ROLE {db}_ADMIN    FROM USER {current_user};
REVOKE ROLE {db}_ENGINEER FROM USER {current_user};
REVOKE ROLE {db}_ANALYST  FROM USER {current_user};
-- 2. Drop functional roles (top of hierarchy down)
DROP ROLE IF EXISTS {db}_ADMIN;
DROP ROLE IF EXISTS {db}_ENGINEER;
DROP ROLE IF EXISTS {db}_ANALYST;
-- 3. Drop database roles per schema (ANALYTICS, ML, GOLD, SILVER, RAW),
--    DDL → RW → R each. BYO: only drop roles demo-builder created.
DROP DATABASE ROLE IF EXISTS {db}.ANALYTICS_DDL;
DROP DATABASE ROLE IF EXISTS {db}.ANALYTICS_RW;
DROP DATABASE ROLE IF EXISTS {db}.ANALYTICS_R;
-- ...repeat for ML, GOLD, SILVER, RAW (whichever exist; BYO: each source schema)

-- Governance (if Phase 2c ran) — before dropping RBAC functional roles
-- and before DROP DATABASE, because tags/policies block schema/DB drops.
-- 1. Unset row access policies from all tables (query POLICY_REFERENCES to find them)
ALTER TABLE {db}.GOLD.{table} DROP ROW ACCESS POLICY {db}.GOVERNANCE.ROW_FILTER;
-- ...repeat for every table with the policy
-- 2. Unset tags from all columns (query TAG_REFERENCES_ALL_COLUMNS for each tag)
ALTER TABLE {db}.GOLD.{table} MODIFY COLUMN {col} UNSET TAG {db}.GOVERNANCE.PII_TYPE;
ALTER TABLE {db}.GOLD.{table} MODIFY COLUMN {col} UNSET TAG {db}.GOVERNANCE.SENSITIVITY;
ALTER TABLE {db}.GOLD.{table} MODIFY COLUMN {col} UNSET TAG {db}.GOVERNANCE.ROW_FILTER_KEY;
-- ...repeat for every tagged column on every layer (RAW, SILVER, GOLD when pipeline; GOLD only otherwise)
-- 3. Detach masking policies from tags
ALTER TAG {db}.GOVERNANCE.PII_TYPE UNSET MASKING POLICY {db}.GOVERNANCE.MASK_PII_STRING;
ALTER TAG {db}.GOVERNANCE.PII_TYPE UNSET MASKING POLICY {db}.GOVERNANCE.MASK_PII_DATE;
ALTER TAG {db}.GOVERNANCE.SENSITIVITY UNSET MASKING POLICY {db}.GOVERNANCE.MASK_SENSITIVE_NUMBER;
-- 4. Drop policies, tags, mapping table
DROP MASKING POLICY IF EXISTS {db}.GOVERNANCE.MASK_PII_STRING;
DROP MASKING POLICY IF EXISTS {db}.GOVERNANCE.MASK_PII_DATE;
DROP MASKING POLICY IF EXISTS {db}.GOVERNANCE.MASK_SENSITIVE_NUMBER;
DROP ROW ACCESS POLICY IF EXISTS {db}.GOVERNANCE.ROW_FILTER;
DROP TAG IF EXISTS {db}.GOVERNANCE.PII_TYPE;
DROP TAG IF EXISTS {db}.GOVERNANCE.SENSITIVITY;
DROP TAG IF EXISTS {db}.GOVERNANCE.ROW_FILTER_KEY;
DROP TABLE IF EXISTS {db}.GOVERNANCE.ROW_ACCESS_MAPPING;
-- 5. Drop GOVERNANCE schema
DROP SCHEMA IF EXISTS {db}.GOVERNANCE;
-- 6. Revoke APPLY privileges
REVOKE APPLY TAG ON ACCOUNT FROM ROLE {db}_ADMIN;
REVOKE APPLY MASKING POLICY ON ACCOUNT FROM ROLE {db}_ADMIN;
REVOKE APPLY ROW ACCESS POLICY ON ACCOUNT FROM ROLE {db}_ADMIN;
-- 7. Revoke entitlement roles from users
REVOKE ROLE {db}_PII_VIEWER     FROM USER {current_user};
REVOKE ROLE {db}_NON_PII_VIEWER FROM USER {current_user};
REVOKE ROLE {db}_ALL_ROWS       FROM USER {current_user};
-- 8. Drop entitlement roles
DROP ROLE IF EXISTS {db}_ALL_ROWS;
DROP ROLE IF EXISTS {db}_NON_PII_VIEWER;
DROP ROLE IF EXISTS {db}_PII_VIEWER;

-- Scratch path only below this line --------------
-- Artifact stage (if Runtime: snowflake; BYO: only if demo-builder created it)
DROP STAGE IF EXISTS {db}.PUBLIC.ARTIFACTS;

-- Database (removes all schemas, tables, DTs, policies)
DROP DATABASE IF EXISTS {db};

-- Warehouse (if created by the demo)
DROP WAREHOUSE IF EXISTS {wh};
```
