# SQL Runbook Templates

Maintain a running log of every SQL statement executed across all phases, including child skills. Merge the SQL returned by background subagents into the log in execution order. When the workflow completes (or the user stops), write two files:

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
-- =============================================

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
-- Database (removes all schemas, tables, DTs, policies)
DROP DATABASE IF EXISTS {db};

-- Warehouse (if created by the demo)
DROP WAREHOUSE IF EXISTS {wh};

-- Role (if created by the demo)
DROP ROLE IF EXISTS {customer}_ANALYST;
```
