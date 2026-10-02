# Governance Patterns

## Always Create These Objects

Every demo gets:
1. An analyst role with masked access
2. Two masking policies (number + percent)
3. Policies applied to ALL layers (RAW through GOLD)

## Role Setup

```sql
CREATE ROLE IF NOT EXISTS <CUSTOMER>_ANALYST 
  COMMENT = 'Analyst role with masked pricing/cost data';
GRANT ROLE <CUSTOMER>_ANALYST TO ROLE ACCOUNTADMIN;
GRANT ROLE <CUSTOMER>_ANALYST TO USER <CURRENT_USER>;

-- Database + schema access
GRANT USAGE ON DATABASE <DB> TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON WAREHOUSE <WH> TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.GOLD TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.ANALYTICS TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.ML TO ROLE <CUSTOMER>_ANALYST;

-- Table access
GRANT SELECT ON ALL DYNAMIC TABLES IN SCHEMA <DB>.GOLD TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL TABLES IN SCHEMA <DB>.GOLD TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL TABLES IN SCHEMA <DB>.ML TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL TABLES IN SCHEMA <DB>.ANALYTICS TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON SEMANTIC VIEW <DB>.ANALYTICS.<SV_NAME> TO ROLE <CUSTOMER>_ANALYST;
```

Note: Do NOT grant access to RAW or SILVER schemas. Analyst role should only see GOLD+.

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

### Apply to ALL layers

This is important — apply masking to RAW, SILVER (if exists), and GOLD:

```sql
-- RAW layer
ALTER TABLE <DB>.RAW.<TABLE> MODIFY COLUMN <COL> 
  SET MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER;

-- SILVER layer (if exists — note: DTs support masking policies)
ALTER DYNAMIC TABLE <DB>.SILVER.<TABLE> MODIFY COLUMN <COL> 
  SET MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER;

-- GOLD layer
ALTER DYNAMIC TABLE <DB>.GOLD.<TABLE> MODIFY COLUMN <COL> 
  SET MASKING POLICY <DB>.GOLD.MASK_FINANCIAL_NUMBER;
```

### Verification

After applying all policies, verify:

```sql
-- Check what's masked
DESCRIBE TABLE <DB>.RAW.<TABLE>;
-- Look for 'policy name' column in output

-- Test as analyst
USE ROLE <CUSTOMER>_ANALYST;
SELECT * FROM <DB>.GOLD.<TABLE> LIMIT 5;
-- Masked columns should show NULL

-- Switch back
USE ROLE ACCOUNTADMIN;
```

## Demo Story

The governance demo flow:
1. Show data as ACCOUNTADMIN — all columns visible
2. Switch to analyst role — cost/margin/PII columns are NULL
3. Show that semantic view and agent automatically enforce masking
4. "Same SQL, different results based on role — zero code changes"

If using CoWork / Snowflake Intelligence:
- Set session role to analyst → agent queries return masked financial data
- Set session role to ACCOUNTADMIN → full visibility
- This is a powerful "data mesh with governance" story
