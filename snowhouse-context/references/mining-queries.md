# Snowhouse mining queries (Phase 0S)

Every statement here is read-only and runs as `snow sql -c snowhouse -f {workdir}/snowhouse/sql/<step>.sql --format json > {workdir}/snowhouse/raw/<step>.json`. Replace `<...>` placeholders; never paste customer values into this file. `<deployment>` is lower case in `JOB_CREDITS_EXTENDED` and upper case in `SNOWHOUSE_IMPORT.<DEPLOYMENT>`.

Sources (adapted from the semantic-skills internal Snowhouse context skill):

| Object | Use |
|---|---|
| `SNOWSCIENCE.DIMENSIONS.DIM_SNOWFLAKE_ACCOUNTS` | Salesforce account ↔ deployment + account id (partition `GENERAL_DATE`) |
| `SNOWSCIENCE.JOB_ANALYTICS.JOB_CREDITS_EXTENDED` | Per-query history with per-query `TOOL` attribution (partition `DS`) |
| `SNOWHOUSE_IMPORT.<DEPLOYMENT>.SCHEMA_ETL_V` / `DATABASE_ETL_V` / `TABLE_ETL_V` / `TABLE_COLUMN_ETL_V` | Customer schema metadata (no rows) |
| `SNOWHOUSE_IMPORT.<DEPLOYMENT>.JOB_ETL_V` | Only for MicroStrategy report headers or session joins (`bi-tool-signals.md`) |

## 0. Access probe (preflight check 6)

```sql
SELECT CURRENT_ACCOUNT() AS acct, CURRENT_ROLE() AS role, CURRENT_WAREHOUSE() AS wh;
SELECT COUNT(*) FROM SNOWSCIENCE.JOB_ANALYTICS.JOB_CREDITS_EXTENDED WHERE DS = CURRENT_DATE() - 1 LIMIT 1;
```
Pass: the connection's account is the Snowhouse account the publish tooling expects, and the second statement returns a row (not a privilege error). A warehouse is required; if `wh` is NULL, add `USE WAREHOUSE <wh>;` with the user's Snowhouse warehouse.

## 1. Resolve the customer

**1a. Salesforce account id**
```sql
SELECT DISTINCT SALESFORCE_ACCOUNT_ID, SALESFORCE_ACCOUNT_NAME
FROM SNOWSCIENCE.DIMENSIONS.DIM_SNOWFLAKE_ACCOUNTS
WHERE GENERAL_DATE = (SELECT MAX(GENERAL_DATE) FROM SNOWSCIENCE.DIMENSIONS.DIM_SNOWFLAKE_ACCOUNTS)
  AND SALESFORCE_ACCOUNT_NAME ILIKE '%<name>%'
ORDER BY SALESFORCE_ACCOUNT_NAME
LIMIT 25;
```

**1b. Every Snowflake account for that id**
```sql
SELECT SNOWFLAKE_DEPLOYMENT, SNOWFLAKE_ACCOUNT_ID, SNOWFLAKE_ACCOUNT_NAME, ORGANIZATION_NAME
FROM SNOWSCIENCE.DIMENSIONS.DIM_SNOWFLAKE_ACCOUNTS
WHERE GENERAL_DATE = (SELECT MAX(GENERAL_DATE) FROM SNOWSCIENCE.DIMENSIONS.DIM_SNOWFLAKE_ACCOUNTS)
  AND SALESFORCE_ACCOUNT_ID = '<sf_id>'
ORDER BY SNOWFLAKE_DEPLOYMENT, SNOWFLAKE_ACCOUNT_ID;
```

**1c. Volume and tools across all of them (pick the target)**
```sql
SELECT DEPLOYMENT, ACCOUNT_ID, COALESCE(TOOL, '(untagged)') AS tool, COUNT(*) AS selects_7d,
       COUNT(DISTINCT QUERY_PARAMETERIZED_HASH) AS patterns
FROM SNOWSCIENCE.JOB_ANALYTICS.JOB_CREDITS_EXTENDED
WHERE DS >= DATEADD('day', -7, CURRENT_DATE())
  AND ACCOUNT_ID IN (<id1>, <id2>, ...)
  AND STATEMENT_TYPE_ID = 4096
GROUP BY 1, 2, 3
ORDER BY selects_7d DESC
LIMIT 60;
```
Large customers often have many accounts across deployments; the busiest is usually the right target. Mine one `(deployment, account_id)` per run.

## 2. Top patterns

```sql
SELECT QUERY_PARAMETERIZED_HASH AS qph,
       ANY_VALUE(TOOL) AS tool,
       COUNT(*) AS exec_count,
       COUNT(DISTINCT USER_NAME) AS distinct_users,
       COUNT(DISTINCT DS) AS active_days,
       MIN(ORIGINAL_START_AT) AS first_seen,
       MAX(ORIGINAL_START_AT) AS last_seen,
       LEFT(ANY_VALUE(DESCRIPTION::STRING), 4000) AS sample_sql
FROM SNOWSCIENCE.JOB_ANALYTICS.JOB_CREDITS_EXTENDED
WHERE DS >= DATEADD('day', -<days>, CURRENT_DATE())
  AND DEPLOYMENT = '<deployment>'
  AND ACCOUNT_ID = <account_id>
  AND STATEMENT_TYPE_ID = 4096
  AND DESCRIPTION IS NOT NULL
  AND QUERY_PARAMETERIZED_HASH IS NOT NULL
  AND TOOL IN (<tools>)                                   -- omit to include untagged
  -- focus terms, if any:
  -- AND (DESCRIPTION::STRING ILIKE '%<term1>%' OR DESCRIPTION::STRING ILIKE '%<term2>%')
  AND DESCRIPTION::STRING NOT ILIKE '%INFORMATION_SCHEMA%'
  AND DESCRIPTION::STRING NOT ILIKE 'SHOW %'
GROUP BY 1
HAVING COUNT(*) >= 3
ORDER BY exec_count * distinct_users DESC
LIMIT <200>;
```
No user names are selected, only a distinct count. If a pattern's text is cut at 4,000 characters and matters (top 20), re-fetch it once:
```sql
SELECT QUERY_PARAMETERIZED_HASH, LEFT(DESCRIPTION::STRING, 16000) AS sql_text
FROM SNOWSCIENCE.JOB_ANALYTICS.JOB_CREDITS_EXTENDED
WHERE DS >= DATEADD('day', -<days>, CURRENT_DATE()) AND DEPLOYMENT = '<deployment>' AND ACCOUNT_ID = <account_id>
  AND QUERY_PARAMETERIZED_HASH IN ('<h1>', '<h2>')
QUALIFY ROW_NUMBER() OVER (PARTITION BY QUERY_PARAMETERIZED_HASH ORDER BY DS DESC) = 1;
```

## 3. Hot tables

Parse locally from `raw/2_patterns.json` (no Snowhouse query):
```python
import json, re, collections
rows = json.load(open("raw/2_patterns.json"))
ref = re.compile(r'(?:FROM|JOIN)\s+((?:"?[\w$]+"?\.){1,2}"?[\w$]+"?)', re.I)
weight = collections.Counter()
for r in rows:
    for t in set(m.replace('"', '').upper() for m in ref.findall(r["SAMPLE_SQL"])):
        weight[t] += int(r["EXEC_COUNT"])
```
Resolve two-part names with the most common database seen for that schema. Keep the top 6-12 that join to each other.

## 4. Schemas (metadata only)

```sql
-- 4a. schema ids for the databases/schemas of the hot tables
SELECT d.NAME AS db_name, s.NAME AS schema_name, s.ID AS schema_id
FROM SNOWHOUSE_IMPORT.<DEPLOYMENT>.SCHEMA_ETL_V s
JOIN SNOWHOUSE_IMPORT.<DEPLOYMENT>.DATABASE_ETL_V d ON s.PARENT_ID = d.ID
WHERE s.ACCOUNT_ID = <account_id> AND s.DELETED_ON IS NULL AND d.DELETED_ON IS NULL
  AND (UPPER(d.NAME), UPPER(s.NAME)) IN (('<DB1>', '<SCH1>'), ('<DB2>', '<SCH2>'));

-- 4b. columns for the hot tables
SELECT s.ID AS schema_id, t.NAME AS table_name, t.KIND_ID AS kind_id,      -- 1 table, 3 view
       c.NAME AS column_name, c.DATA_TYPE_ALIAS AS data_type, c.ORDINAL AS ordinal, c.IS_NULLABLE AS is_nullable
FROM SNOWHOUSE_IMPORT.<DEPLOYMENT>.TABLE_ETL_V t
JOIN SNOWHOUSE_IMPORT.<DEPLOYMENT>.TABLE_COLUMN_ETL_V c ON c.PARENT_ID = t.ID
JOIN SNOWHOUSE_IMPORT.<DEPLOYMENT>.SCHEMA_ETL_V s ON t.PARENT_ID = s.ID
WHERE t.ACCOUNT_ID = <account_id>
  AND t.PARENT_ID IN (<schema_id1>, <schema_id2>)
  AND t.DELETED_ON IS NULL AND c.DELETED_ON IS NULL
  AND UPPER(t.NAME) IN ('<T1>', '<T2>', ...)
ORDER BY t.NAME, c.ORDINAL
LIMIT 5000;
```
`COLUMN_ETL_V` does not exist; use `TABLE_COLUMN_ETL_V` and join by `PARENT_ID`. A hot table missing here is usually a view in another schema or a temp object; drop it and note it.

## 5. Pattern extraction (local, over the kept patterns)

Run in Python over `raw/2_patterns.json`; no further Snowhouse queries.

| Pattern | Regex sketch (case-insensitive) | Becomes |
|---|---|---|
| Aggregate with alias | `(SUM\|COUNT\|AVG\|MIN\|MAX)\s*\((DISTINCT\s+)?([^()]+)\)\s+AS\s+"?([^",\s]+)` | metric (alias = business name) |
| Conditional aggregate | `SUM\s*\(\s*CASE\s+WHEN .+? END\s*\)` | conditional metric |
| Ratio | two aggregates divided, or alias ending `pct`, `rate`, `ratio`, `share`, `%` | derived metric |
| Derived dimension | `CASE\s+WHEN .+? END\s+AS\s+"?(\w+)` | computed dimension |
| Filter predicate | `WHERE` / `AND` terms `col = 'v'`, `col IN ('a','b')`, `col IS NOT NULL`, `col = 1` | common filter (keep if in > 20% of patterns touching that table) |
| Categorical values | literals in `IN (...)`, `= '...'`, CASE `THEN '...'` | `sample_values` per column (synthetic categories) |
| Snapshot | `MAX(<date>)` subselects, columns named `*balance*`, `*stock*`, `*inventory*`, `*snapshot*`, `*_eod*` | semi-additive metric |
| Join | `JOIN x ON a.col = b.col` | relationship (`confidence: mined`) |
| Date grain | `DATE_TRUNC('<grain>', col)`, `GROUP BY` on date parts | default time grain per fact |

Strip BI comments (`-- Sigma Σ …`, `/* … Projectname: … */`, `-- Looker Query Context …`) before storing any sample SQL, and hash any email inside them first.

## 6. Turning patterns into eval questions

For each of the top 20 patterns: name the measure (its alias), the group-by dimensions, the filters and the time window in business words. Phrasing rules (they raise Cortex Analyst pass rates): say the top-N explicitly ("top 10"), avoid "versus" (it invites a UNION), give the time window, and use business terms rather than column names. Keep the pattern hash as `source_qph` so Phase 5 can rewrite the gold SQL against the demo tables.
