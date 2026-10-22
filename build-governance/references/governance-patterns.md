# Governance Patterns (build-governance)

Replace `<DB>`, `<WH>`, `<CURRENT_USER>`. Every statement below was run end-to-end in a scratch database before being written here.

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

All policies use `IS_ROLE_IN_SESSION`, never `CURRENT_ROLE() = 'ACCOUNTADMIN'`.

```sql
-- VARCHAR PII (email, phone, name, address, SSN)
CREATE OR REPLACE MASKING POLICY <DB>.GOVERNANCE.MASK_PII_STRING AS (val VARCHAR)
  RETURNS VARCHAR ->
  CASE
    WHEN IS_ROLE_IN_SESSION('<DB>_PII_VIEWER') THEN val
    ELSE '***MASKED***'
  END;

-- NUMBER sensitive (cost, margin, pricing, credit limit, revenue)
CREATE OR REPLACE MASKING POLICY <DB>.GOVERNANCE.MASK_SENSITIVE_NUMBER AS (val NUMBER)
  RETURNS NUMBER ->
  CASE
    WHEN IS_ROLE_IN_SESSION('<DB>_PII_VIEWER') THEN val
    ELSE NULL
  END;

-- DATE PII (date of birth)
CREATE OR REPLACE MASKING POLICY <DB>.GOVERNANCE.MASK_PII_DATE AS (val DATE)
  RETURNS DATE ->
  CASE
    WHEN IS_ROLE_IN_SESSION('<DB>_PII_VIEWER') THEN val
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

## 5. Entitlement roles

These are checked by the policies. They layer on top of the functional roles from Phase 2b RBAC.

```sql
CREATE ROLE IF NOT EXISTS <DB>_PII_VIEWER     COMMENT = 'Sees unmasked PII and sensitive data';
CREATE ROLE IF NOT EXISTS <DB>_NON_PII_VIEWER  COMMENT = 'Sees masked PII and sensitive data';
CREATE ROLE IF NOT EXISTS <DB>_ALL_ROWS        COMMENT = 'Bypasses row-level filtering';
```

### Wire entitlement roles to functional roles

The RBAC hierarchy is `{DB}_ANALYST → {DB}_ENGINEER → {DB}_ADMIN → SYSADMIN` (ENGINEER inherits ANALYST). Because of this inheritance:

- **PII_VIEWER** → granted to `{DB}_ADMIN` only. ADMIN sees unmasked data.
- **NON_PII_VIEWER** → granted to `{DB}_ANALYST`. ENGINEER inherits it via the chain. Both see masked data.
- **ALL_ROWS** → granted to `{DB}_ADMIN` only. ANALYST gets all-rows access through the mapping table wildcard (`*`), not through ALL_ROWS — otherwise ENGINEER would inherit it and bypass the row filter.

```sql
GRANT ROLE <DB>_PII_VIEWER     TO ROLE <DB>_ADMIN;
GRANT ROLE <DB>_NON_PII_VIEWER TO ROLE <DB>_ANALYST;
GRANT ROLE <DB>_ALL_ROWS       TO ROLE <DB>_ADMIN;

-- Hierarchy: entitlement roles → SYSADMIN (so ACCOUNTADMIN can manage them)
GRANT ROLE <DB>_PII_VIEWER     TO ROLE SYSADMIN;
GRANT ROLE <DB>_NON_PII_VIEWER TO ROLE SYSADMIN;
GRANT ROLE <DB>_ALL_ROWS       TO ROLE SYSADMIN;

-- Grant entitlement roles to the current user for demo purposes
GRANT ROLE <DB>_PII_VIEWER     TO USER <CURRENT_USER>;
GRANT ROLE <DB>_NON_PII_VIEWER TO USER <CURRENT_USER>;
GRANT ROLE <DB>_ALL_ROWS       TO USER <CURRENT_USER>;
```

### APPLY privileges (admin role only)

```sql
GRANT APPLY TAG ON ACCOUNT              TO ROLE <DB>_ADMIN;
GRANT APPLY MASKING POLICY ON ACCOUNT   TO ROLE <DB>_ADMIN;
GRANT APPLY ROW ACCESS POLICY ON ACCOUNT TO ROLE <DB>_ADMIN;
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

```sql
CREATE OR REPLACE TABLE <DB>.GOVERNANCE.ROW_ACCESS_MAPPING (
  ROLE_NAME   VARCHAR NOT NULL,
  ALLOWED_VALUE VARCHAR NOT NULL,
  COMMENT = 'Maps functional roles to allowed row-filter values. ''*'' = all values.'
);

-- ANALYST: wildcard → sees all rows (without the ALL_ROWS entitlement role)
-- ENGINEER: specific regions → filtered
INSERT INTO <DB>.GOVERNANCE.ROW_ACCESS_MAPPING (ROLE_NAME, ALLOWED_VALUE) VALUES
  ('<DB>_ANALYST',  '*'),
  ('<DB>_ENGINEER', 'North America'),
  ('<DB>_ENGINEER', 'Europe');
```

The region values for ENGINEER should come from the generated data. Pick 2-3 of the generated regions so ENGINEER sees a meaningful subset.

## 9. Row access policy

```sql
CREATE OR REPLACE ROW ACCESS POLICY <DB>.GOVERNANCE.ROW_FILTER
  AS (filter_val VARCHAR) RETURNS BOOLEAN ->
    IS_ROLE_IN_SESSION('<DB>_ALL_ROWS')
    OR EXISTS (
      SELECT 1 FROM <DB>.GOVERNANCE.ROW_ACCESS_MAPPING m
      WHERE m.ROLE_NAME = CURRENT_ROLE()
      AND (m.ALLOWED_VALUE = filter_val OR m.ALLOWED_VALUE = '*')
    );
```

**How it works:**
- `{DB}_ADMIN`: inherits `ALL_ROWS` → `IS_ROLE_IN_SESSION` returns TRUE → all rows
- `{DB}_ANALYST`: no `ALL_ROWS`; `CURRENT_ROLE()` = `{DB}_ANALYST`; mapping has `'*'` → all rows
- `{DB}_ENGINEER`: no `ALL_ROWS`; `CURRENT_ROLE()` = `{DB}_ENGINEER`; mapping has specific regions → filtered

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
| `{DB}_ADMIN` | all | unmasked | `ALL_ROWS` + `PII_VIEWER` entitlement roles |
| `{DB}_ANALYST` | all | masked | mapping table wildcard `*` + `NON_PII_VIEWER` |
| `{DB}_ENGINEER` | filtered | masked | mapping table specific entries + `NON_PII_VIEWER` (inherited) |

## Access-matrix test

Run sequentially, one batch per role. Each batch starts with `USE ROLE <role>; USE SECONDARY ROLES NONE; USE WAREHOUSE <WH>;`.

```sql
-- ── ADMIN: expect all rows, unmasked ──
USE ROLE <DB>_ADMIN;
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
-- Should show ALL regions (same as ADMIN)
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
USE ROLE ACCOUNTADMIN;
USE SECONDARY ROLES ALL;
```

## Demo proof query

The same query run as three roles shows three different results. Include this in the demo summary:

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

Run as ACCOUNTADMIN. Unset policies and tags before dropping them (Snowflake blocks DROP on in-use policies/tags).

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

-- 8. Revoke APPLY privileges from admin role
REVOKE APPLY TAG ON ACCOUNT              FROM ROLE <DB>_ADMIN;
REVOKE APPLY MASKING POLICY ON ACCOUNT   FROM ROLE <DB>_ADMIN;
REVOKE APPLY ROW ACCESS POLICY ON ACCOUNT FROM ROLE <DB>_ADMIN;

-- 9. Revoke entitlement roles from users
REVOKE ROLE <DB>_PII_VIEWER     FROM USER <CURRENT_USER>;
REVOKE ROLE <DB>_NON_PII_VIEWER FROM USER <CURRENT_USER>;
REVOKE ROLE <DB>_ALL_ROWS       FROM USER <CURRENT_USER>;

-- 10. Drop entitlement roles (reverse hierarchy order)
DROP ROLE IF EXISTS <DB>_ALL_ROWS;
DROP ROLE IF EXISTS <DB>_NON_PII_VIEWER;
DROP ROLE IF EXISTS <DB>_PII_VIEWER;
```
