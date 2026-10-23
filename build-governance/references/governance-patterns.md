# Governance Patterns (build-governance)

Replace `<DB>`, `<WH>`, `<CURRENT_USER>`, `<OWNER_ROLE>` (the role that runs the build and owns the objects; see `../../build-rbac/references/rbac-patterns.md`).

There are no entitlement roles. Policies check three roles directly with `IS_ROLE_IN_SESSION`:

| Role in session | Rows | PII / sensitive |
|---|---|---|
| `SYSADMIN` or `<OWNER_ROLE>` (covers ACCOUNTADMIN) | all | unmasked |
| `{DB}_ANALYST` | all | masked |
| `{DB}_ENGINEER` | filtered via the mapping table | masked |

The owner branch also keeps Dynamic Table refresh correct: DTs refresh as their owner, so they read unmasked, unfiltered upstream data.

If `<OWNER_ROLE>` is SYSADMIN or ACCOUNTADMIN, drop the redundant `IS_ROLE_IN_SESSION('<OWNER_ROLE>')` term. The policy role logic (owner / ANALYST / ENGINEER branches) was verified by running these exact expressions under three roles with `USE SECONDARY ROLES NONE`; run the access-matrix test below on every build to confirm the attached policies.

## 1. GOVERNANCE schema

```sql
CREATE SCHEMA IF NOT EXISTS <DB>.GOVERNANCE;
```

## 2. Tags

```sql
CREATE OR REPLACE TAG <DB>.GOVERNANCE.PII_TYPE
  ALLOWED_VALUES 'email', 'phone', 'ssn', 'address', 'dob', 'name', 'id_number'
  COMMENT = 'PII classification — drives tag-based masking';

CREATE OR REPLACE TAG <DB>.GOVERNANCE.SENSITIVITY
  ALLOWED_VALUES 'financial', 'internal'
  COMMENT = 'Data sensitivity — drives tag-based masking for financial columns';

CREATE OR REPLACE TAG <DB>.GOVERNANCE.ROW_FILTER_KEY
  COMMENT = 'Marks the column used for row-level filtering (e.g. REGION)';
```

## 3. Masking policies

All policies use `IS_ROLE_IN_SESSION`, never `CURRENT_ROLE() = '...'`. Only the owner branch sees real values; ANALYST, ENGINEER and everyone else get the masked value.

```sql
-- VARCHAR PII (email, phone, name, address, SSN)
CREATE OR REPLACE MASKING POLICY <DB>.GOVERNANCE.MASK_PII_STRING AS (val VARCHAR)
  RETURNS VARCHAR ->
  CASE
    WHEN IS_ROLE_IN_SESSION('SYSADMIN') OR IS_ROLE_IN_SESSION('<OWNER_ROLE>') THEN val
    ELSE '***MASKED***'
  END;

-- NUMBER sensitive (cost, margin, pricing, credit limit)
CREATE OR REPLACE MASKING POLICY <DB>.GOVERNANCE.MASK_SENSITIVE_NUMBER AS (val NUMBER)
  RETURNS NUMBER ->
  CASE
    WHEN IS_ROLE_IN_SESSION('SYSADMIN') OR IS_ROLE_IN_SESSION('<OWNER_ROLE>') THEN val
    ELSE NULL
  END;

-- DATE PII (date of birth)
CREATE OR REPLACE MASKING POLICY <DB>.GOVERNANCE.MASK_PII_DATE AS (val DATE)
  RETURNS DATE ->
  CASE
    WHEN IS_ROLE_IN_SESSION('SYSADMIN') OR IS_ROLE_IN_SESSION('<OWNER_ROLE>') THEN val
    ELSE NULL
  END;
```

## 4. Attach masking policies to tags (tag-based masking)

A tag supports one masking policy per data type. Tagging a column auto-applies the matching policy.

```sql
ALTER TAG <DB>.GOVERNANCE.PII_TYPE SET MASKING POLICY <DB>.GOVERNANCE.MASK_PII_STRING;
ALTER TAG <DB>.GOVERNANCE.PII_TYPE SET MASKING POLICY <DB>.GOVERNANCE.MASK_PII_DATE;
ALTER TAG <DB>.GOVERNANCE.SENSITIVITY SET MASKING POLICY <DB>.GOVERNANCE.MASK_SENSITIVE_NUMBER;
```

## 5. APPLY privileges

`<OWNER_ROLE>` creates the tags and policies and applies them. It holds APPLY TAG / MASKING POLICY / ROW ACCESS POLICY already when it is ACCOUNTADMIN; otherwise grant them to it (as ACCOUNTADMIN). Never grant APPLY to `{DB}_ANALYST` or `{DB}_ENGINEER`.

```sql
-- Only if <OWNER_ROLE> is not ACCOUNTADMIN:
GRANT APPLY TAG ON ACCOUNT               TO ROLE <OWNER_ROLE>;
GRANT APPLY MASKING POLICY ON ACCOUNT    TO ROLE <OWNER_ROLE>;
GRANT APPLY ROW ACCESS POLICY ON ACCOUNT TO ROLE <OWNER_ROLE>;
```

## 6. Tag every PII and sensitive column

Scan the GOLD schema (and RAW/SILVER when they exist) for columns that match each category. Apply the tag — the masking policy auto-attaches via step 4.

### Which columns to tag

| Tag | Tag value | Column name patterns |
|-----|-----------|---------------------|
| `PII_TYPE` | `email` | EMAIL, EMAIL_ADDRESS |
| `PII_TYPE` | `phone` | PHONE, PHONE_NUMBER, MOBILE, FAX |
| `PII_TYPE` | `name` | FULL_NAME, FIRST_NAME, LAST_NAME, CUSTOMER_NAME, CONTACT_NAME |
| `PII_TYPE` | `address` | ADDRESS, MAILING_ADDRESS, STREET, CITY (when combined), POSTAL_CODE |
| `PII_TYPE` | `ssn` | SSN, SSN_LAST4, SOCIAL_SECURITY, TAX_ID, NATIONAL_ID |
| `PII_TYPE` | `dob` | DATE_OF_BIRTH, DOB, BIRTH_DATE |
| `PII_TYPE` | `id_number` | DRIVERS_LICENSE, PASSPORT_NUMBER |
| `SENSITIVITY` | `financial` | COST, COGS, MARGIN, GROSS_MARGIN, NET_MARGIN, MARGIN_PCT, WHOLESALE_PRICE, LIST_PRICE, UNIT_COST, STANDARD_COST, DISCOUNT_PCT, PROMO_SPEND, FREIGHT_AMOUNT, CREDIT_LIMIT, ANNUAL_REVENUE |

### Apply tags to columns

For plain tables (default path):
```sql
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL>
  SET TAG <DB>.GOVERNANCE.PII_TYPE = '<value>';

ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL>
  SET TAG <DB>.GOVERNANCE.SENSITIVITY = 'financial';
```

For Dynamic Tables (transforms path — same syntax, use `ALTER DYNAMIC TABLE`):
```sql
ALTER DYNAMIC TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL>
  SET TAG <DB>.GOVERNANCE.PII_TYPE = '<value>';
```

Also tag RAW and SILVER columns when those layers exist.

## 7. Row-filter dimension tagging

Tag every column used for row filtering. This does NOT auto-attach a row access policy (Snowflake tag-based row access policies exist but the direct-attach approach is simpler and GA).

```sql
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN REGION
  SET TAG <DB>.GOVERNANCE.ROW_FILTER_KEY = 'region';
```

## 8. Row access mapping table

Only ENGINEER is filtered, so only ENGINEER has rows here.

```sql
CREATE OR REPLACE TABLE <DB>.GOVERNANCE.ROW_ACCESS_MAPPING (
  ROLE_NAME     VARCHAR NOT NULL,
  ALLOWED_VALUE VARCHAR NOT NULL
) COMMENT = 'Row-filter values allowed for the filtered functional role';

INSERT INTO <DB>.GOVERNANCE.ROW_ACCESS_MAPPING (ROLE_NAME, ALLOWED_VALUE) VALUES
  ('<DB>_ENGINEER', 'North America'),
  ('<DB>_ENGINEER', 'Europe');
```

Pick 2-3 of the generated filter values (`SELECT DISTINCT <filter_col>` from a fact table) so ENGINEER sees a meaningful subset.

## 9. Row access policy

```sql
CREATE OR REPLACE ROW ACCESS POLICY <DB>.GOVERNANCE.ROW_FILTER
  AS (filter_val VARCHAR) RETURNS BOOLEAN ->
    IS_ROLE_IN_SESSION('SYSADMIN') OR IS_ROLE_IN_SESSION('<OWNER_ROLE>')   -- owner: all rows
    OR IS_ROLE_IN_SESSION('<DB>_ANALYST')                                 -- analyst: all rows
    OR (IS_ROLE_IN_SESSION('<DB>_ENGINEER') AND EXISTS (                  -- engineer: mapped values
          SELECT 1 FROM <DB>.GOVERNANCE.ROW_ACCESS_MAPPING m
          WHERE m.ROLE_NAME = '<DB>_ENGINEER' AND m.ALLOWED_VALUE = filter_val));
```

Any other role sees no rows. The mapping-table lookup runs with the policy owner's rights, so the functional roles need no grant on `GOVERNANCE`.

## 10. Attach row access policy to tables

Use the tag inventory to find every table with the `ROW_FILTER_KEY` tag, then attach the row access policy to each. The tagged column name is the policy argument.

```sql
-- Find tables with the ROW_FILTER_KEY tag
SELECT * FROM TABLE(
  INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS(
    '<DB>.GOVERNANCE.ROW_FILTER_KEY', 'TAG'
  )
);

-- Attach to each table (one per table, not per column)
ALTER TABLE <DB>.GOLD.<TABLE> ADD ROW ACCESS POLICY
  <DB>.GOVERNANCE.ROW_FILTER ON (<FILTER_COLUMN>);
```

For Dynamic Tables:
```sql
ALTER DYNAMIC TABLE <DB>.GOLD.<TABLE> ADD ROW ACCESS POLICY
  <DB>.GOVERNANCE.ROW_FILTER ON (<FILTER_COLUMN>);
```

## Expected access matrix

| Role | Rows | PII/sensitive | Mechanism |
|------|------|---------------|-----------|
| `<OWNER_ROLE>` (SYSADMIN and above) | all | unmasked | owner branch of every policy |
| `{DB}_ANALYST` | all | masked | ANALYST branch of `ROW_FILTER`; masking ELSE |
| `{DB}_ENGINEER` | filtered | masked | mapping table; masking ELSE |

## Access-matrix test

Run sequentially, one batch per role. Each batch starts with `USE ROLE <role>; USE SECONDARY ROLES NONE; USE WAREHOUSE <WH>;`.

```sql
-- ── OWNER: expect all rows, unmasked ──
USE ROLE <OWNER_ROLE>;
USE SECONDARY ROLES NONE;
USE WAREHOUSE <WH>;
SELECT REGION, COUNT(*) FROM <DB>.GOLD.<FACT_TABLE> GROUP BY REGION ORDER BY REGION;
-- Should show ALL regions
SELECT <PII_COL>, <FINANCIAL_COL> FROM <DB>.GOLD.<DIM_TABLE> LIMIT 5;
-- Should show real values (not NULL, not ***MASKED***)

-- ── ANALYST: expect all rows, masked ──
USE ROLE <DB>_ANALYST;
USE SECONDARY ROLES NONE;
USE WAREHOUSE <WH>;
SELECT REGION, COUNT(*) FROM <DB>.GOLD.<FACT_TABLE> GROUP BY REGION ORDER BY REGION;
-- Should show ALL regions (same as OWNER)
SELECT <PII_COL>, <FINANCIAL_COL> FROM <DB>.GOLD.<DIM_TABLE> LIMIT 5;
-- PII: '***MASKED***'; financial: NULL

-- ── ENGINEER: expect filtered rows, masked ──
USE ROLE <DB>_ENGINEER;
USE SECONDARY ROLES NONE;
USE WAREHOUSE <WH>;
SELECT REGION, COUNT(*) FROM <DB>.GOLD.<FACT_TABLE> GROUP BY REGION ORDER BY REGION;
-- Should show only the regions in the mapping table
SELECT <PII_COL>, <FINANCIAL_COL> FROM <DB>.GOLD.<DIM_TABLE> LIMIT 5;
-- PII: '***MASKED***'; financial: NULL

-- ── Restore ──
USE ROLE <OWNER_ROLE>;
USE SECONDARY ROLES ALL;
```

## Demo proof query

The same query run as `<OWNER_ROLE>`, `{DB}_ANALYST` and `{DB}_ENGINEER` shows three different results. Include this in the demo summary:

```sql
-- Run this query as each role to show governance in action:
SELECT
  REGION,
  COUNT(*) AS ROW_COUNT,
  <PII_COL> AS SAMPLE_PII,
  <FINANCIAL_COL> AS SAMPLE_FINANCIAL
FROM <DB>.GOLD.<FACT_OR_DIM_TABLE>
GROUP BY REGION, <PII_COL>, <FINANCIAL_COL>
LIMIT 10;
```

## Teardown (reverse order)

Run as `<OWNER_ROLE>`. Unset policies and tags before dropping them (Snowflake blocks DROP on in-use policies/tags).

```sql
-- 1. Unset row access policies from tables
--    Find all tables with the policy attached:
SELECT * FROM TABLE(INFORMATION_SCHEMA.POLICY_REFERENCES(
  POLICY_NAME => '<DB>.GOVERNANCE.ROW_FILTER'
));
--    Then for each table:
ALTER TABLE <DB>.GOLD.<TABLE> DROP ROW ACCESS POLICY <DB>.GOVERNANCE.ROW_FILTER;
-- (or ALTER DYNAMIC TABLE for DTs)

-- 2. Unset tags from columns (this detaches the tag-based masking automatically)
--    Find all tagged columns:
SELECT * FROM TABLE(
  INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS(
    '<DB>.GOVERNANCE.PII_TYPE', 'TAG'
  )
);
SELECT * FROM TABLE(
  INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS(
    '<DB>.GOVERNANCE.SENSITIVITY', 'TAG'
  )
);
SELECT * FROM TABLE(
  INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS(
    '<DB>.GOVERNANCE.ROW_FILTER_KEY', 'TAG'
  )
);
--    Then for each column:
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL> UNSET TAG <DB>.GOVERNANCE.PII_TYPE;
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL> UNSET TAG <DB>.GOVERNANCE.SENSITIVITY;
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL> UNSET TAG <DB>.GOVERNANCE.ROW_FILTER_KEY;

-- 3. Detach masking policies from tags
ALTER TAG <DB>.GOVERNANCE.PII_TYPE UNSET MASKING POLICY <DB>.GOVERNANCE.MASK_PII_STRING;
ALTER TAG <DB>.GOVERNANCE.PII_TYPE UNSET MASKING POLICY <DB>.GOVERNANCE.MASK_PII_DATE;
ALTER TAG <DB>.GOVERNANCE.SENSITIVITY UNSET MASKING POLICY <DB>.GOVERNANCE.MASK_SENSITIVE_NUMBER;

-- 4. Drop policies
DROP MASKING POLICY IF EXISTS <DB>.GOVERNANCE.MASK_PII_STRING;
DROP MASKING POLICY IF EXISTS <DB>.GOVERNANCE.MASK_PII_DATE;
DROP MASKING POLICY IF EXISTS <DB>.GOVERNANCE.MASK_SENSITIVE_NUMBER;
DROP ROW ACCESS POLICY IF EXISTS <DB>.GOVERNANCE.ROW_FILTER;

-- 5. Drop tags
DROP TAG IF EXISTS <DB>.GOVERNANCE.PII_TYPE;
DROP TAG IF EXISTS <DB>.GOVERNANCE.SENSITIVITY;
DROP TAG IF EXISTS <DB>.GOVERNANCE.ROW_FILTER_KEY;

-- 6. Drop mapping table
DROP TABLE IF EXISTS <DB>.GOVERNANCE.ROW_ACCESS_MAPPING;

-- 7. Drop GOVERNANCE schema
DROP SCHEMA IF EXISTS <DB>.GOVERNANCE;

-- 8. Only if APPLY was granted to a non-ACCOUNTADMIN owner in § 5:
REVOKE APPLY TAG ON ACCOUNT               FROM ROLE <OWNER_ROLE>;
REVOKE APPLY MASKING POLICY ON ACCOUNT    FROM ROLE <OWNER_ROLE>;
REVOKE APPLY ROW ACCESS POLICY ON ACCOUNT FROM ROLE <OWNER_ROLE>;
-- The functional roles are dropped in the RBAC teardown; governance creates no roles.
```
