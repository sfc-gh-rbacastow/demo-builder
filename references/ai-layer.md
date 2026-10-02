# AI Layer Reference: Semantic View + Search + Agent (SQL DDL)

This reference uses pure SQL DDL — no YAML, no CLI tools, no third-party dependencies. Every statement runs directly via `snowflake_sql_execute`.

## 1. CREATE SEMANTIC VIEW (DDL)

### Syntax Pattern

```sql
CREATE OR REPLACE SEMANTIC VIEW <DB>.<SCHEMA>.<VIEW_NAME>

  TABLES (
    <alias> AS <DB>.<SCHEMA>.<TABLE> PRIMARY KEY (<PK_COL>)
      WITH SYNONYMS = ('<syn1>', '<syn2>')
      COMMENT = '<description>',
    ...
  )

  RELATIONSHIPS (
    <rel_name> AS <child_alias>(<FK_COL>) REFERENCES <parent_alias>(<PK_COL>),
    ...
  )

  FACTS (
    <table_alias>.<fact_name> AS <sql_expression>
      WITH SYNONYMS = ('<syn1>')
      COMMENT = '<description>'
      SAMPLE_VALUES ('<val1>', '<val2>', '<val3>'),
    ...
  )

  DIMENSIONS (
    <table_alias>.<dim_name> AS <sql_expression>
      WITH SYNONYMS = ('<syn1>')
      COMMENT = '<description>'
      SAMPLE_VALUES ('<val1>', '<val2>')
      IS_ENUM,   -- optional: means sample_values are the COMPLETE set
    ...
  )

  METRICS (
    -- Table-scoped metrics (aggregated)
    <table_alias>.<metric_name> AS <aggregate_expression>
      COMMENT = '<description>',
    -- Derived metrics (cross-table, no table prefix)
    <derived_metric_name> AS <expression_using_other_metrics>,
    ...
  )

  COMMENT = '<view description>'

  AI_SQL_GENERATION '<instructions for SQL generation>'

  AI_QUESTION_CATEGORIZATION '<instructions for question classification>'

  AI_VERIFIED_QUERIES (
    <vqr_name> AS (
      QUESTION '<natural language question>'
      VERIFIED_AT <unix_timestamp_seconds>
      ONBOARDING_QUESTION TRUE
      VERIFIED_BY '(ANALYST = ''<email>'')'
      SQL '<full SQL query>'
    ),
    ...
  );
```

### CRITICAL RULES

1. **Clause order matters:** TABLES -> RELATIONSHIPS -> FACTS -> DIMENSIONS -> METRICS -> COMMENT -> AI_SQL_GENERATION -> AI_QUESTION_CATEGORIZATION -> AI_VERIFIED_QUERIES
2. **Table references in TABLES block:** Use FULLY QUALIFIED names (`DB.SCHEMA.TABLE`)
3. **Table references everywhere else:** Use SHORT alias names only (the alias defined in TABLES)
4. **Fact/dimension names:** The name is what YOU define. The `AS` clause is the SQL expression. Names do NOT need to match column names — but for demo-builder, we ALWAYS match them to avoid confusion.
5. **Column names convention:** `<table_alias>.<COLUMN_NAME> AS <physical_column_name>` — the name after the dot and the expression after AS should MATCH the physical column name exactly.
6. **Commas:** Items within a block are comma-separated. Last item has NO trailing comma.
7. **Single quotes in COMMENT/VQR:** Escape with doubled quotes: `it''s`
8. **SAMPLE_VALUES:** Always strings, even for numbers: `SAMPLE_VALUES ('100', '200')`
9. **IS_ENUM:** Only on dimensions. Means sample_values are the complete set.
10. **VQR SQL:** Use physical table names (fully qualified), not semantic view aliases.
11. **Derived metrics:** No table prefix. Can reference other metrics: `my_ratio AS table1.metric_a / NULLIF(table2.metric_b, 0)`
12. **SYNONYMS on tables:** `WITH SYNONYMS = (...)` (note the = sign)
13. **SYNONYMS on facts/dimensions/metrics:** `WITH SYNONYMS = (...)` (same pattern)

### Comprehensive Semantic View Checklist

For every demo, the semantic view MUST include:

- [ ] **ALL tables** in GOLD and ML schemas — don't leave any out
- [ ] **ALL columns** from each table as either facts or dimensions — don't skip columns
- [ ] **Column names match physical names exactly** — `COMMUNITY_NAME AS COMMUNITY_NAME`, not renamed
- [ ] **PRIMARY KEY** on every table used in relationships
- [ ] **ALL relationships** between fact and dimension tables
- [ ] **SYNONYMS** on all columns (at least 2-3 per column)
- [ ] **SAMPLE_VALUES** on all dimension columns and key fact columns
- [ ] **IS_ENUM** on dimensions with a fixed small set of values (e.g., care levels, status values)
- [ ] **COMMENT** on every table, fact, dimension, and metric
- [ ] **15-25 METRICS** covering all key business measures, including derived cross-table metrics
- [ ] **AI_SQL_GENERATION** with detailed table usage guide
- [ ] **20+ VQRs** with first 4 marked ONBOARDING_QUESTION TRUE
- [ ] **AI_QUESTION_CATEGORIZATION** with guardrails

### Testing Before Deploy

Before running CREATE SEMANTIC VIEW:
1. **Compile check:** Run with `only_compile=true` first to catch syntax errors
2. **VQR validation:** Run every VQR SQL query independently to verify it returns correct results
3. **Column verification:** Run `DESCRIBE TABLE` for every table to confirm all column names exist

---

## 2. CREATE CORTEX SEARCH SERVICE (DDL)

### Syntax Pattern

```sql
CREATE OR REPLACE CORTEX SEARCH SERVICE <DB>.<SCHEMA>.<SERVICE_NAME>
  ON <search_text_column>
  ATTRIBUTES <attr_col1>, <attr_col2>, ...
  WAREHOUSE = <WH>
  TARGET_LAG = '1 day'
AS (
  SELECT
    <search_text_column>,
    <attr_col1>,
    <attr_col2>,
    ...
  FROM <DB>.<SCHEMA>.<SOURCE_TABLE>
);
```

### Key Rules

1. **ON column:** The main text column to search. Must be VARCHAR.
2. **ATTRIBUTES:** Columns you can filter on in search queries. Must be in the SELECT.
3. **Date columns:** Cast to VARCHAR in the SELECT if needed for filtering.
4. **TARGET_LAG:** How often the index refreshes. '1 day' is fine for demos.
5. **WAREHOUSE:** Use the same warehouse as the rest of the demo.
6. The source table should have 10-20+ documents, each 300-800 words.

### Unstructured Data Table Pattern

```sql
CREATE OR REPLACE TABLE <DB>.ANALYTICS.<DOCS_TABLE> (
  DOC_ID NUMBER AUTOINCREMENT,
  REPORT_TITLE VARCHAR,
  REPORT_TEXT VARCHAR,        -- The searchable text (300-800 words each)
  REPORT_TYPE VARCHAR,        -- Category for filtering
  REPORT_DATE DATE,
  AUTHOR VARCHAR
);
```

---

## 3. CREATE AGENT (SQL DDL with YAML Specification)

### Syntax Pattern

```sql
CREATE OR REPLACE AGENT <DB>.<SCHEMA>.<AGENT_NAME>
  COMMENT = '<description>'
  PROFILE = '{"display_name": "<Display Name>", "avatar": "SparklesAgentIcon", "color": "<brand_color>"}'
  FROM SPECIFICATION
  $$
  models:
    orchestration: auto

  orchestration:
    capabilities:
      analytical_search: true
    tool_not_accessible: accept

  instructions:
    response: '<response instructions with customer context>'
    orchestration: '<tool selection instructions>'
    sample_questions:
      - question: '<question 1>'
      - question: '<question 2>'
      - question: '<question 3>'
      - question: '<question 4>'

  tools:
    - tool_spec:
        type: 'cortex_analyst_text_to_sql'
        name: '<AnalystToolName>'
        description: '<what data this queries>'
    - tool_spec:
        type: 'cortex_search'
        name: '<SearchToolName>'
        description: '<what content this searches>'
    - tool_spec:
        type: 'data_to_chart'
        name: 'data_to_chart'
        description: 'Generates visualizations from data'
    - tool_spec:
        type: 'code_execution'
        name: 'code_execution'
    - tool_spec:
        type: 'web_search'
        name: 'web_search'

  tool_resources:
    <AnalystToolName>:
      semantic_view: '<DB>.<SCHEMA>.<SEMANTIC_VIEW>'
    <SearchToolName>:
      search_service: '<DB>.<SCHEMA>.<SEARCH_SERVICE>'
      max_results: '5'
      title_column: 'REPORT_TITLE'
  $$;
```

### Key Rules

1. **PROFILE:** Must be a JSON string (single-quoted). Keys: display_name, avatar, color.
2. **Specification:** YAML format inside `$$ ... $$` dollar-quoted block.
3. **models.orchestration:** Use `auto` to let Snowflake pick the best model.
4. **5 tools minimum:** cortex_analyst_text_to_sql, cortex_search, data_to_chart, code_execution, web_search.
5. **tool_resources:** Keys must match tool names exactly.
6. **semantic_view:** Fully qualified name: `DB.SCHEMA.VIEW_NAME`.
7. **search_service:** Fully qualified name: `DB.SCHEMA.SERVICE_NAME`.
8. **Response instructions:** Include customer-specific context — key metrics, brands, terminology. The agent should sound knowledgeable about the customer's business.
9. **Orchestration instructions:** Tell the agent when to use each tool.
10. **sample_questions:** 4 questions that showcase the demo's best capabilities.
11. **No token/budget limits for demos** — remove the budget block to let the agent run freely.

### Grants for Analyst Role

After creating all agents, grant access:

```sql
GRANT REFERENCES, SELECT ON SEMANTIC VIEW <DB>.ANALYTICS.<SV> TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON CORTEX SEARCH SERVICE <DB>.ANALYTICS.<CSS> TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL TABLES IN SCHEMA <DB>.ANALYTICS TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL DYNAMIC TABLES IN SCHEMA <DB>.GOLD TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON DATABASE <DB> TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.GOLD TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.ANALYTICS TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON WAREHOUSE <WH> TO ROLE <CUSTOMER>_ANALYST;
```

### Multiple Agents Pattern

When creating multiple agents over the same semantic view, differentiate them by:

1. **Name:** `{COMPANY}_AGENT` (general), `{COMPANY}_{ROLE}_AGENT` (scoped)
2. **System prompt:** The scoped agent should:
   - Reference the specific role ("You are an assistant for {role} at {company}")
   - Focus on role-relevant metrics and dimensions
   - Use role-specific terminology
   - Include guardrails ("Focus on {domain} questions. For questions outside your scope, suggest the user ask the general analytics agent.")
3. **Sample questions:** Role-specific, not generic
4. **PROFILE:** Different display_name and color for each agent

---

## Common Errors and Fixes

| Error | Cause | Fix |
|-------|-------|-----|
| `syntax error ... unexpected 'AS'` in FACTS/DIMS | Wrong clause order or missing comma | Check clause order: TABLES -> RELATIONSHIPS -> FACTS -> DIMENSIONS -> METRICS |
| `invalid identifier '<COL>'` | Column doesn't exist in physical table | Run DESCRIBE TABLE to verify column names |
| `Requested semantic expression ... must be one of the following types` | Used a fact name where a dimension was expected (or vice versa) | Move the column to the correct block (FACTS vs DIMENSIONS) |
| `Multi-path relationship ... not supported` | Two relationships between same tables without USING clause | Add USING (<relationship_name>) to the metric |
| Agent spec validation error | Invalid YAML in specification | Check indentation, ensure tool names match between tools and tool_resources |
| `Object does not exist` on search service | Search service hasn't finished building | Wait a few minutes for the initial index build |
| VQR SQL fails | Query references aliases instead of physical tables | Use fully qualified table names in VQR SQL |
