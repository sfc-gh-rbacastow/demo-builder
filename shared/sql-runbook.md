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
-- ── 2.2 Tables (DDL with PK/FK constraints; GOLD by default, RAW if transforms)
-- ── 2.3 Dimension Data (INSERT)
-- ── 2.3 Fact Data (INSERT)

-- ── Phase 2b: Standard RBAC (if ticked; BYO runs it after Phase 0)
-- ── 2b.2 Access database roles per schema (<S>_R, <S>_RW, <S>_DDL) + future grants
-- ── 2b.3 Functional roles (<DB>_ANALYST/_ENGINEER/_ADMIN), warehouse, SYSADMIN, current user

-- ── Phase 3: Transformation + Governance (scratch)
-- ── 3.1-3.2 SILVER / GOLD Dynamic Tables (only if RAW→GOLD transforms)
-- ── 3.3 Masking Policies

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

-- Scratch path only below this line --------------
-- Artifact stage (if Runtime: snowflake; BYO: only if demo-builder created it)
DROP STAGE IF EXISTS {db}.PUBLIC.ARTIFACTS;

-- Database (removes all schemas, tables, DTs, policies)
DROP DATABASE IF EXISTS {db};

-- Warehouse (if created by the demo)
DROP WAREHOUSE IF EXISTS {wh};
```
