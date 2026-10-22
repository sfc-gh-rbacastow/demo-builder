# Governance Patterns

## Always Create These Objects

Every demo gets:
1. Two masking policies (number + percent)
2. Policies applied to GOLD; also to RAW and SILVER when those layers exist (transforms path)

Roles are not created here: Standard RBAC (`../../build-rbac/SKILL.md`, Phase 2b) creates the `<SCHEMA>_R/_RW/_DDL` database roles and the `{DB}_ANALYST`, `{DB}_ENGINEER`, `{DB}_ADMIN` functional roles. `{DB}_ANALYST` is the role used to show masking.

## Masking Policies

### Create two standard policies

```sql
CREATE OR REPLACE MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER AS (val NUMBER)
  RETURNS NUMBER ->
  CASE
    WHEN CURRENT_ROLE() = 'ACCOUNTADMIN' THEN val
    ELSE NULL
  END;

CREATE OR REPLACE MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_PERCENT AS (val NUMBER)
  RETURNS NUMBER ->
  CASE
    WHEN CURRENT_ROLE() = 'ACCOUNTADMIN' THEN val
    ELSE NULL
  END;
```

For VARCHAR columns (PII like email, phone):
```sql
CREATE OR REPLACE MASKING POLICY <DB>.GOLD.MASK_PII_STRING AS (val VARCHAR)
  RETURNS VARCHAR ->
  CASE
    WHEN CURRENT_ROLE() = 'ACCOUNTADMIN' THEN val
    ELSE '***MASKED***'
  END;
```

### Which columns to mask

| Category | Example Columns | Policy |
|----------|----------------|--------|
| **Cost data** | STANDARD_COST, COST_OF_GOODS, COGS | MASK_FINANCIAL_NUMBER |
| **Margin data** | GROSS_MARGIN, NET_MARGIN, MARGIN_PER_CASE | MASK_FINANCIAL_NUMBER |
| **Margin percentages** | GROSS_MARGIN_PCT, MARGIN_PCT, DISCOUNT_PCT | MASK_FINANCIAL_PERCENT |
| **Pricing (internal)** | WHOLESALE_PRICE, LIST_PRICE | MASK_FINANCIAL_NUMBER |
| **Spend data** | PROMO_SPEND, FREIGHT_AMOUNT | MASK_FINANCIAL_NUMBER |
| **PII** | EMAIL, PHONE, SSN, CREDIT_CARD | MASK_PII_STRING |
| **Credit/Financial** | CREDIT_LIMIT, ANNUAL_REVENUE | MASK_FINANCIAL_NUMBER |

### Apply to every layer that exists

Financial policies (MASK_FINANCIAL_NUMBER / MASK_FINANCIAL_PERCENT) always. MASK_PII_STRING only if PII masking was ticked at intake or PII columns were generated.

Default path: GOLD holds plain tables, so use `ALTER TABLE`:

```sql
ALTER TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL>
  SET MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER;
```

Transforms path: also mask RAW and SILVER, and use `ALTER DYNAMIC TABLE` for DTs. Apply after the DTs are final — `CREATE OR REPLACE DYNAMIC TABLE` drops the policies.

```sql
-- RAW layer (transforms only)
ALTER TABLE <DB>.RAW.<TABLE> MODIFY COLUMN <COL> 
  SET MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER;

-- SILVER layer (transforms + SILVER only — note: DTs support masking policies)
ALTER DYNAMIC TABLE <DB>.SILVER.<TABLE> MODIFY COLUMN <COL> 
  SET MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER;

-- GOLD layer (Dynamic Tables, transforms only)
ALTER DYNAMIC TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL> 
  SET MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER;
```

### Verification

After applying all policies, verify:

```sql
-- Check what's masked
DESCRIBE TABLE <DB>.GOLD.<TABLE>;   -- and RAW/SILVER tables if they exist
-- Look for 'policy name' column in output

-- Test as analyst (secondary roles off, or ACCOUNTADMIN leaks through)
USE ROLE <DB>_ANALYST;
USE SECONDARY ROLES NONE;
SELECT * FROM <DB>.GOLD.<TABLE> LIMIT 5;
-- Masked columns should show NULL

-- Switch back
USE ROLE ACCOUNTADMIN;
USE SECONDARY ROLES ALL;
```

## Demo Story

The governance demo flow:
1. Show data as ACCOUNTADMIN — all columns visible
2. Switch to `<DB>_ANALYST` — cost/margin/PII columns are NULL
3. Show that semantic view and agent automatically enforce masking
4. "Same SQL, different results based on role — zero code changes"

If using CoWork / Snowflake Intelligence:
- Set session role to `<DB>_ANALYST` → agent queries return masked financial data
- Set session role to ACCOUNTADMIN → full visibility
- This is a powerful "data mesh with governance" story
