# RBAC Patterns (build-rbac)

Replace `<DB>`, `<S>`, `<WH>`, `<CURRENT_USER>`. Every statement below was run end-to-end in a scratch database before being written here.

## Access roles, per schema `<S>`

```sql
CREATE DATABASE ROLE IF NOT EXISTS <DB>.<S>_R   COMMENT = 'Read <S>';
CREATE DATABASE ROLE IF NOT EXISTS <DB>.<S>_RW  COMMENT = 'Read/write <S>';
CREATE DATABASE ROLE IF NOT EXISTS <DB>.<S>_DDL COMMENT = 'Create objects in <S>';

-- _R: usage + read, existing and future
GRANT USAGE ON DATABASE <DB> TO DATABASE ROLE <DB>.<S>_R;
GRANT USAGE ON SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_R;
GRANT SELECT ON ALL TABLES         IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_R;
GRANT SELECT ON ALL VIEWS          IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_R;
GRANT SELECT ON ALL DYNAMIC TABLES IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_R;
GRANT SELECT ON FUTURE TABLES         IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_R;
GRANT SELECT ON FUTURE VIEWS          IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_R;
GRANT SELECT ON FUTURE DYNAMIC TABLES IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_R;

-- _RW: _R + DML
GRANT DATABASE ROLE <DB>.<S>_R TO DATABASE ROLE <DB>.<S>_RW;
GRANT INSERT, UPDATE, DELETE, TRUNCATE ON ALL TABLES    IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_RW;
GRANT INSERT, UPDATE, DELETE, TRUNCATE ON FUTURE TABLES IN SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_RW;

-- _DDL: _RW + create
GRANT DATABASE ROLE <DB>.<S>_RW TO DATABASE ROLE <DB>.<S>_DDL;
GRANT CREATE TABLE, CREATE VIEW, CREATE DYNAMIC TABLE, CREATE SEQUENCE, CREATE FUNCTION,
      CREATE PROCEDURE, CREATE STAGE, CREATE FILE FORMAT, CREATE TASK, CREATE STREAM
  ON SCHEMA <DB>.<S> TO DATABASE ROLE <DB>.<S>_DDL;
```

### AI schema extras (`ANALYTICS` on scratch; the AI-object schema on BYO)

```sql
GRANT SELECT, REFERENCES ON FUTURE SEMANTIC VIEWS     IN SCHEMA <DB>.ANALYTICS TO DATABASE ROLE <DB>.ANALYTICS_R;
GRANT USAGE ON FUTURE CORTEX SEARCH SERVICES          IN SCHEMA <DB>.ANALYTICS TO DATABASE ROLE <DB>.ANALYTICS_R;
GRANT USAGE ON FUTURE AGENTS                          IN SCHEMA <DB>.ANALYTICS TO DATABASE ROLE <DB>.ANALYTICS_R;
GRANT CREATE SEMANTIC VIEW, CREATE CORTEX SEARCH SERVICE, CREATE AGENT
  ON SCHEMA <DB>.ANALYTICS TO DATABASE ROLE <DB>.ANALYTICS_DDL;
```

## Functional roles

These roles are designed so governance (Phase 2c tag-based masking + row access) can layer on top without changes: ADMIN gets full rights on every schema, ANALYST and ENGINEER are read-oriented on curated data and never see RAW/SILVER directly.

```sql
CREATE ROLE IF NOT EXISTS <DB>_ANALYST  COMMENT = 'Reads curated data (GOLD, ANALYTICS[, ML]) and AI objects';
CREATE ROLE IF NOT EXISTS <DB>_ENGINEER COMMENT = 'Builds pipelines in RAW/SILVER/GOLD[/ML]; inherits ANALYST';
CREATE ROLE IF NOT EXISTS <DB>_ADMIN    COMMENT = 'Owns the demo database objects; inherits ENGINEER';

-- ANALYST: curated read only (never RAW or SILVER)
GRANT DATABASE ROLE <DB>.GOLD_R      TO ROLE <DB>_ANALYST;
GRANT DATABASE ROLE <DB>.ANALYTICS_R TO ROLE <DB>_ANALYST;
GRANT DATABASE ROLE <DB>.ML_R        TO ROLE <DB>_ANALYST;      -- only if ML

-- ENGINEER: build every data layer that exists
GRANT DATABASE ROLE <DB>.RAW_DDL    TO ROLE <DB>_ENGINEER;      -- only if RAW
GRANT DATABASE ROLE <DB>.SILVER_DDL TO ROLE <DB>_ENGINEER;      -- only if SILVER
GRANT DATABASE ROLE <DB>.GOLD_DDL   TO ROLE <DB>_ENGINEER;
GRANT DATABASE ROLE <DB>.ML_DDL     TO ROLE <DB>_ENGINEER;      -- only if ML

-- ADMIN: everything, including the AI schema
GRANT DATABASE ROLE <DB>.ANALYTICS_DDL TO ROLE <DB>_ADMIN;

-- Hierarchy
GRANT ROLE <DB>_ANALYST  TO ROLE <DB>_ENGINEER;
GRANT ROLE <DB>_ENGINEER TO ROLE <DB>_ADMIN;
GRANT ROLE <DB>_ADMIN    TO ROLE SYSADMIN;

-- Warehouse
GRANT USAGE ON WAREHOUSE <WH> TO ROLE <DB>_ANALYST;
GRANT USAGE ON WAREHOUSE <WH> TO ROLE <DB>_ENGINEER;
GRANT USAGE, OPERATE ON WAREHOUSE <WH> TO ROLE <DB>_ADMIN;

-- Current user
GRANT ROLE <DB>_ANALYST  TO USER <CURRENT_USER>;
GRANT ROLE <DB>_ENGINEER TO USER <CURRENT_USER>;
GRANT ROLE <DB>_ADMIN    TO USER <CURRENT_USER>;
```

BYO: `<DB>_ANALYST` gets `<S>_R` and `<DB>_ENGINEER` gets `<S>_RW` on each source schema; `<DB>_ADMIN` gets `<S>_DDL`. Do not grant DDL on the user's schemas to the engineer role.

## Expected access matrix (scratch)

| Role | RAW | SILVER | GOLD | ML | ANALYTICS |
|---|---|---|---|---|---|
| `<DB>_ANALYST` | denied | denied | read | read | read + SV/search/agent usage |
| `<DB>_ENGINEER` | create | create | create | create | read |
| `<DB>_ADMIN` | create | create | create | create | create |

## Access-matrix test

One batch per check, run sequentially (not as parallel tool calls), each starting with `USE ROLE <role>; USE SECONDARY ROLES NONE; USE WAREHOUSE <WH>;`:

```sql
-- ANALYST: expect success
SELECT COUNT(*) FROM <DB>.GOLD.<ANY_TABLE>;
-- ANALYST: expect "does not exist or not authorized" (only if RAW exists)
SELECT COUNT(*) FROM <DB>.RAW.<ANY_TABLE>;
-- ANALYST: expect "Insufficient privileges ... INSERT"
INSERT INTO <DB>.GOLD.<ANY_TABLE> SELECT * FROM <DB>.GOLD.<ANY_TABLE> WHERE 1 = 0;
-- ENGINEER: expect success (RAW if it exists)
SELECT COUNT(*) FROM <DB>.RAW.<ANY_TABLE>;
-- ENGINEER: expect "Insufficient privileges ... CREATE VIEW"
CREATE VIEW <DB>.ANALYTICS.RBAC_PROBE AS SELECT 1 AS X;
-- ADMIN: expect success, then drop it
CREATE VIEW <DB>.ANALYTICS.RBAC_PROBE AS SELECT 1 AS X;
DROP VIEW <DB>.ANALYTICS.RBAC_PROBE;
```

Finish with `USE ROLE ACCOUNTADMIN; USE SECONDARY ROLES ALL;`. Record each result in the Phase 2b outputs.

## Teardown (reverse order)

Revoke every functional role from users first, then drop in reverse hierarchy order. Run as ACCOUNTADMIN.

```sql
-- 1. Revoke from users (the current user and any others granted during the demo)
REVOKE ROLE <DB>_ADMIN    FROM USER <CURRENT_USER>;
REVOKE ROLE <DB>_ENGINEER FROM USER <CURRENT_USER>;
REVOKE ROLE <DB>_ANALYST  FROM USER <CURRENT_USER>;

-- 2. Drop functional roles (top of hierarchy down)
DROP ROLE IF EXISTS <DB>_ADMIN;
DROP ROLE IF EXISTS <DB>_ENGINEER;
DROP ROLE IF EXISTS <DB>_ANALYST;

-- 3. Drop database roles per schema: AI schema first, then data schemas
--    in reverse layer order (ML, GOLD, SILVER, RAW), DDL → RW → R each.
DROP DATABASE ROLE IF EXISTS <DB>.ANALYTICS_DDL;
DROP DATABASE ROLE IF EXISTS <DB>.ANALYTICS_RW;
DROP DATABASE ROLE IF EXISTS <DB>.ANALYTICS_R;
-- ...repeat for ML, GOLD, SILVER, RAW (whichever exist)
DROP DATABASE ROLE IF EXISTS <DB>.<S>_DDL;
DROP DATABASE ROLE IF EXISTS <DB>.<S>_RW;
DROP DATABASE ROLE IF EXISTS <DB>.<S>_R;
```

Dropping a functional role that owns objects (e.g. Dynamic Tables an engineer built) transfers their ownership to the dropping role, so run this as ACCOUNTADMIN before `DROP DATABASE`. On BYO the database stays, so the database-role drops are required; only drop roles that demo-builder created (the three functional roles and the per-schema access roles for schemas listed in the spec).
