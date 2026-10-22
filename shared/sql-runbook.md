# SQL Runbook Templates

Every phase appends each statement it executes to `{workdir}/{customer}_sql_log.sql` under a header `-- Phase N: <name>` (Phase 0 BYO introspection through Phase 7 demo app). Background subagents return their SQL statements; the main session appends them to the log. No phase relies on conversation memory for the log. When the workflow completes (or the user stops), the orchestrator assembles two files from that log, in phase order:

## Phase timing

Every phase header in the SQL log must include start and end timestamps for later comparison of parallel vs sequential runs:

```sql
-- ── Phase 2: Data generation ── start: 2026-10-22T14:03:12Z ──

... SQL statements ...

-- ── Phase 2: Data generation ── end: 2026-10-22T14:05:47Z ──
```

Background phases that run in parallel (6, 7a, 5a) get the same format. The main session writes both the start and end lines — for background agents, the start line is written when the agent is launched and the end line when its output is received and written.

1. **`{customer}_demo_setup.sql`** — every CREATE, INSERT, CALL in execution order with section headers. Safe to re-run from scratch.
2. **`{customer}_demo_teardown.sql`** — DROP statements in reverse dependency order. Uncommented and ready to run.

For the BYO path, the setup runbook contains only Phase 5+ objects, and the teardown **must not** drop the user's existing databases. Drop only objects the demo created (agents, search services, semantic views, any demo schema).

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

-- ── Phase 3: Transformation + Governance (scratch)
-- ── 3.1-3.2 SILVER / GOLD Dynamic Tables (only if RAW→GOLD transforms)
-- ── 3.3 Masking Policies
-- ── 3.3 Analyst Role & Grants

-- ── Phase 5: Semantic View + Search + Agents ──
-- ── 5.1 Semantic View
-- ── 5.2 Search Service
-- ── 5.3 Agents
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

-- Scratch path only below this line --------------
-- Artifact stage (if Runtime: snowflake; BYO: only if demo-builder created it)
DROP STAGE IF EXISTS {db}.PUBLIC.ARTIFACTS;

-- Database (removes all schemas, tables, DTs, policies)
DROP DATABASE IF EXISTS {db};

-- Warehouse (if created by the demo)
DROP WAREHOUSE IF EXISTS {wh};

-- Role (if created by the demo)
DROP ROLE IF EXISTS {customer}_ANALYST;
```
