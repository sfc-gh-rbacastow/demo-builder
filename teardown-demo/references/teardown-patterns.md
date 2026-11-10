# Teardown patterns (validated)

Run as `<OWNER_ROLE>` or ACCOUNTADMIN after `USE SECONDARY ROLES NONE;`.

**Validation (2026-11-10, Snowhouse, `TEMP.DEMO_TEARDOWN_TEST_*` as TEMP_DB_RL):** a scratch demo with GOLD and GOVERNANCE schemas, a table with a row access policy, a column masking policy and a tag, a mapping table, an artifact stage, a semantic view, a Cortex Search service and an agent was inventoried with the queries below, then torn down in this order with zero leftovers. Snowhouse does not let that role create databases, warehouses, account roles or database roles, or set masking policies on tags, so `DROP DATABASE`, `DROP WAREHOUSE`, `DROP ROLE`, `DROP DATABASE ROLE`, `REVOKE ROLE` and `ALTER TAG ... UNSET MASKING POLICY` were not exercised there; a schema drop stood in for the database drop.

Observed: `DROP MASKING POLICY` and `DROP ROW ACCESS POLICY` fail while attached ("cannot be dropped/replaced as it is associated with one or more entities"), so unset them first. `DROP TAG` succeeds while attached (it detaches), but unset it anyway so the log shows each column.

Placeholders: `<DB>` database, `<WH>` warehouse, `<USERNAME>` app owner user, `<SERVICE>` app service (`<CUSTOMER_UPPER>_APP`).

## Inventory

`SHOW` output is read with `RESULT_SCAN` to get owner, comment and created_on for the provenance check. Escape `_` in `LIKE` so `<DB>_%` doesn't match unrelated roles.

```sql
SHOW DATABASES LIKE '<DB>';
SELECT "name","owner","comment","created_on" FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()));
SHOW WAREHOUSES LIKE '<WH>';
SELECT "name","owner","comment","created_on" FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()));
SHOW ROLES LIKE '<DB>\\_%';
SELECT "name","owner","comment","created_on" FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()));
SHOW DATABASE ROLES IN DATABASE <DB>;
SHOW GRANTS OF ROLE <DB>_ANALYST;          -- users to revoke from (granted_to = USER)
SHOW GRANTS OF ROLE <DB>_ENGINEER;
SHOW APPLICATION SERVICES LIKE '<SERVICE>' IN SCHEMA USER$<USERNAME>.PUBLIC;
SHOW AGENTS IN DATABASE <DB>;
SHOW CORTEX SEARCH SERVICES IN DATABASE <DB>;
SHOW SEMANTIC VIEWS IN DATABASE <DB>;
SHOW STAGES LIKE 'ARTIFACTS' IN SCHEMA <DB>.PUBLIC;
-- Governance attachments, per governed table:
SELECT policy_name, policy_kind, ref_entity_name, ref_column_name, tag_name
FROM TABLE(<DB>.INFORMATION_SCHEMA.POLICY_REFERENCES(
  REF_ENTITY_NAME => '<DB>.GOLD.<TABLE>', REF_ENTITY_DOMAIN => 'table'));
SELECT tag_name, column_name, tag_value
FROM TABLE(<DB>.INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS('<DB>.GOLD.<TABLE>', 'table'));
```

BYO: run the AI-layer and RBAC lines against the demo-created objects only; skip the database/warehouse lines unless the spec says demo-builder created them.

## Drop order

```sql
-- 1. App
DROP APPLICATION SERVICE IF EXISTS USER$<USERNAME>.PUBLIC.<SERVICE>;
-- 2. AI layer
DROP AGENT IF EXISTS <DB>.ANALYTICS.<AGENT>;
DROP CORTEX SEARCH SERVICE IF EXISTS <DB>.ANALYTICS.<SEARCH_SERVICE>;
DROP SEMANTIC VIEW IF EXISTS <DB>.ANALYTICS.<SEMANTIC_VIEW>;
-- 3. Governance (unset before drop: attached policies/tags block DROP)
ALTER TABLE <DB>.GOLD.<TABLE> DROP ROW ACCESS POLICY <DB>.GOVERNANCE.ROW_FILTER;
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL> UNSET MASKING POLICY;   -- policy set directly on a column
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL> UNSET TAG <DB>.GOVERNANCE.PII_TYPE;
ALTER TAG <DB>.GOVERNANCE.PII_TYPE UNSET MASKING POLICY <DB>.GOVERNANCE.MASK_PII_STRING;
DROP MASKING POLICY IF EXISTS <DB>.GOVERNANCE.MASK_PII_STRING;
DROP ROW ACCESS POLICY IF EXISTS <DB>.GOVERNANCE.ROW_FILTER;
DROP TAG IF EXISTS <DB>.GOVERNANCE.PII_TYPE;
DROP TABLE IF EXISTS <DB>.GOVERNANCE.ROW_ACCESS_MAPPING;
DROP SCHEMA IF EXISTS <DB>.GOVERNANCE;
-- 4. RBAC
REVOKE ROLE <DB>_ANALYST FROM USER <USER>;   -- each user from SHOW GRANTS OF ROLE
DROP ROLE IF EXISTS <DB>_ENGINEER;
DROP ROLE IF EXISTS <DB>_ANALYST;
DROP DATABASE ROLE IF EXISTS <DB>.GOLD_DDL;  -- DDL -> RW -> R, per schema
DROP DATABASE ROLE IF EXISTS <DB>.GOLD_RW;
DROP DATABASE ROLE IF EXISTS <DB>.GOLD_R;
-- 5. Scratch only
DROP STAGE IF EXISTS <DB>.PUBLIC.ARTIFACTS;
DROP DATABASE IF EXISTS <DB>;
DROP WAREHOUSE IF EXISTS <WH>;
```

`DROP APPLICATION SERVICE IF EXISTS` on a service that is already gone returns "already dropped" rather than an error, so it is safe to keep in every runbook.

## Verify

Re-run the inventory. Each `SHOW` should return zero rows for dropped objects; a quick count after the last `SHOW`:

```sql
SHOW ROLES LIKE '<DB>\\_%';
SELECT COUNT(*) AS LEFTOVERS FROM TABLE(RESULT_SCAN(LAST_QUERY_ID()));
```
