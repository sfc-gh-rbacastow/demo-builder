# RBAC Patterns (build-rbac)

Replace `<DB>`, `<S>`, `<WH>`, `<CURRENT_USER>`, `<OWNER_ROLE>`.

`<OWNER_ROLE>` is the role that runs the build and owns the demo objects: `SELECT CURRENT_ROLE()` at the start of the build, normally `SYSADMIN` (or `ACCOUNTADMIN`, which holds SYSADMIN). Record it in `## Environment` → `Owner role`.

## Model

- **Database roles (access roles), per schema, in a hierarchy:** `<S>_R` → granted to `<S>_RW` → granted to `<S>_DDL`.
- **Two functional (account) roles only:** `{DB}_ANALYST` gets `_R` database roles; `{DB}_ENGINEER` gets `_RW` database roles.
- **Functional roles are never granted to each other.** Each is granted only to `SYSADMIN` and to the current user.
- **`_DDL` database roles go to `<OWNER_ROLE>`**, which creates and owns every object.

```
SYSADMIN ──┬── {DB}_ANALYST  ── <S>_R   (GOLD, ANALYTICS[, ML])
           ├── {DB}_ENGINEER ── <S>_RW  (every schema)
           └── <OWNER_ROLE>  ── <S>_DDL (every schema)    -- if <OWNER_ROLE> is not SYSADMIN/ACCOUNTADMIN, grant it to SYSADMIN
inside <DB>:  <S>_R → <S>_RW → <S>_DDL
```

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

## Functional roles and owner

```sql
CREATE ROLE IF NOT EXISTS <DB>_ANALYST  COMMENT = 'Reads curated data (GOLD, ANALYTICS[, ML]) and uses AI objects';
CREATE ROLE IF NOT EXISTS <DB>_ENGINEER COMMENT = 'Reads and writes data in every demo schema';

-- ANALYST: _R on curated schemas only (never RAW or SILVER)
GRANT DATABASE ROLE <DB>.GOLD_R      TO ROLE <DB>_ANALYST;
GRANT DATABASE ROLE <DB>.ANALYTICS_R TO ROLE <DB>_ANALYST;
GRANT DATABASE ROLE <DB>.ML_R        TO ROLE <DB>_ANALYST;      -- only if ML

-- ENGINEER: _RW on every schema that exists
GRANT DATABASE ROLE <DB>.RAW_RW       TO ROLE <DB>_ENGINEER;    -- only if RAW
GRANT DATABASE ROLE <DB>.SILVER_RW    TO ROLE <DB>_ENGINEER;    -- only if SILVER
GRANT DATABASE ROLE <DB>.GOLD_RW      TO ROLE <DB>_ENGINEER;
GRANT DATABASE ROLE <DB>.ML_RW        TO ROLE <DB>_ENGINEER;    -- only if ML
GRANT DATABASE ROLE <DB>.ANALYTICS_RW TO ROLE <DB>_ENGINEER;

-- OWNER: _DDL on every schema (it creates and owns the objects)
GRANT DATABASE ROLE <DB>.<S>_DDL TO ROLE <OWNER_ROLE>;          -- repeat per schema

-- Both functional roles roll up to SYSADMIN only. Never grant one to the other.
GRANT ROLE <DB>_ANALYST  TO ROLE SYSADMIN;
GRANT ROLE <DB>_ENGINEER TO ROLE SYSADMIN;

-- Warehouse
GRANT USAGE ON WAREHOUSE <WH> TO ROLE <DB>_ANALYST;
GRANT USAGE ON WAREHOUSE <WH> TO ROLE <DB>_ENGINEER;

-- Current user
GRANT ROLE <DB>_ANALYST  TO USER <CURRENT_USER>;
GRANT ROLE <DB>_ENGINEER TO USER <CURRENT_USER>;
```

BYO: `<DB>_ANALYST` gets `<S>_R` and `<DB>_ENGINEER` gets `<S>_RW` on each source schema; `<OWNER_ROLE>` gets `_DDL` only on the schema that holds the demo's AI objects. Do not grant DDL on the user's own schemas.

## Expected access matrix (scratch)

| Role | RAW | SILVER | GOLD | ML | ANALYTICS |
|---|---|---|---|---|---|
| `<DB>_ANALYST` | denied | denied | read | read | read + SV/search/agent usage |
| `<DB>_ENGINEER` | read/write | read/write | read/write | read/write | read/write + SV/search/agent usage; no CREATE |
| `<OWNER_ROLE>` | create (owner) | create | create | create | create |

## Access-matrix test

One batch per check, run sequentially (not as parallel tool calls), each starting with `USE ROLE <role>; USE SECONDARY ROLES NONE; USE WAREHOUSE <WH>;`:

```sql
-- ANALYST: expect success
SELECT COUNT(*) FROM <DB>.GOLD.<ANY_TABLE>;
-- ANALYST: expect "does not exist or not authorized" (only if RAW exists)
SELECT COUNT(*) FROM <DB>.RAW.<ANY_TABLE>;
-- ANALYST: expect "Insufficient privileges ... INSERT"
INSERT INTO <DB>.GOLD.<ANY_TABLE> SELECT * FROM <DB>.GOLD.<ANY_TABLE> WHERE 1 = 0;
-- ENGINEER: expect success (RAW if it exists), and DML succeeds
SELECT COUNT(*) FROM <DB>.RAW.<ANY_TABLE>;
INSERT INTO <DB>.GOLD.<ANY_TABLE> SELECT * FROM <DB>.GOLD.<ANY_TABLE> WHERE 1 = 0;
-- ENGINEER: expect "Insufficient privileges ... CREATE VIEW"
CREATE VIEW <DB>.GOLD.RBAC_PROBE AS SELECT 1 AS X;
-- OWNER: expect success, then drop it
CREATE VIEW <DB>.GOLD.RBAC_PROBE AS SELECT 1 AS X;
DROP VIEW <DB>.GOLD.RBAC_PROBE;
-- Hierarchy: expect no row granting one functional role to the other
SHOW GRANTS OF ROLE <DB>_ANALYST;    -- grantees: SYSADMIN and users only
SHOW GRANTS OF ROLE <DB>_ENGINEER;   -- grantees: SYSADMIN and users only
```

Finish with `USE ROLE <OWNER_ROLE>; USE SECONDARY ROLES ALL;`. Record each result in the Phase 2b outputs.

## Teardown (reverse order)

Run as `<OWNER_ROLE>` (or ACCOUNTADMIN). Revoke the functional roles from users first, then drop them, then the database roles.

```sql
-- 1. Revoke from users (the current user and any others granted during the demo)
REVOKE ROLE <DB>_ENGINEER FROM USER <CURRENT_USER>;
REVOKE ROLE <DB>_ANALYST  FROM USER <CURRENT_USER>;

-- 2. Drop the two functional roles (independent; any order)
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

On scratch, `DROP DATABASE` removes the database roles too; dropping them first is harmless. On BYO the database stays, so the database-role drops are required. Only drop roles demo-builder created: the two functional roles and the per-schema access roles for schemas listed in the spec.
