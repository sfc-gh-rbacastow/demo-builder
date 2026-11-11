# AI Layer Reference: Semantic View + Search + Agent (SQL DDL)

This reference uses pure SQL DDL — no YAML, no CLI tools, no third-party dependencies. Every statement runs directly via `snowflake_sql_execute`.

## 1. CREATE SEMANTIC VIEW (DDL)

### Syntax Pattern

```sql
CREATE OR REPLACE SEMANTIC VIEW <DB>.<SCHEMA>.<VIEW_NAME>

  TABLES (
    <alias> AS <DB>.<SCHEMA>.<TABLE> PRIMARY KEY (<PK_COL>)
      WITH SYNONYMS = ('<syn1>', '<syn2>')
      comment = '<description>',
    ...
  )

  RELATIONSHIPS (
    <rel_name> AS <child_alias>(<FK_COL>) REFERENCES <parent_alias>(<PK_COL>),
    ...
  )

  FACTS (
    <table_alias>.<fact_name> AS <sql_expression>
      WITH SYNONYMS = ('<syn1>')
      comment = '<description>'
      SAMPLE_VALUES ('<val1>', '<val2>', '<val3>'),
    ...
  )

  DIMENSIONS (
    <table_alias>.<dim_name> AS <sql_expression>
      WITH SYNONYMS = ('<syn1>')
      comment = '<description>'
      SAMPLE_VALUES ('<val1>', '<val2>')
      IS_ENUM,   -- optional: means sample_values are the COMPLETE set
    ...
  )

  METRICS (
    <table_alias>.<metric_name> AS <agg_expression>
      comment = '<description>',
    -- Derived metrics (cross-table, no table prefix)
    <derived_metric_name> AS <expression_using_other_metrics>,
    ...
  )

  comment = '<view description>'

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

### CRITICAL SYNTAX RULES

1. **Clause order matters:** TABLES -> RELATIONSHIPS -> FACTS -> DIMENSIONS -> METRICS -> comment -> AI_SQL_GENERATION -> AI_QUESTION_CATEGORIZATION -> AI_VERIFIED_QUERIES
2. **`comment` must be lowercase:** Use `comment = '...'` — NEVER `COMMENT = '...'` (uppercase causes syntax errors).
3. **`AI_SQL_GENERATION` is a bare string:** `AI_SQL_GENERATION '<instructions>'` — NOT `ai_sql_generation = (INSTRUCTIONS => '...')`. No equals sign, no tuple syntax.
4. **`AI_VERIFIED_QUERIES` is uppercase, no equals:** `AI_VERIFIED_QUERIES (...)` — NOT `ai_verified_queries = (...)`.
5. **VQR clause order inside each query:** QUESTION, VERIFIED_AT, ONBOARDING_QUESTION, VERIFIED_BY, SQL. ONBOARDING_QUESTION comes BEFORE VERIFIED_BY.
6. **Table references in TABLES block:** Use FULLY QUALIFIED names (`DB.SCHEMA.TABLE`).
7. **Table references everywhere else:** Use SHORT alias names only (the alias defined in TABLES).
8. **Fact/dimension names MUST equal physical column names.** `<table_alias>.REGION AS REGION` — never `CALLS_REGION`. Same-named dimensions on different logical tables are allowed; do NOT prefix to disambiguate. This prevents VQR replay failures where Analyst rewrites queries using the semantic name.
9. **`AS` clause specifies the physical column expression**, not a display name.
10. **Commas:** Items within a block are comma-separated. Last item has NO trailing comma.
11. **Single quotes in comment/VQR:** Escape with doubled quotes: `it''s`
12. **SAMPLE_VALUES:** Always strings, even for numbers: `SAMPLE_VALUES ('100', '200')`
13. **IS_ENUM:** Only on dimensions. Means sample_values are the complete set.
14. **VQR SQL:** Use physical table names (fully qualified), not semantic view aliases.
15. **Metrics use direct aggregate expressions:** `<table>.<metric> AS SUM(<table>.<fact>)` — NOT `AGGREGATE(SUM, ...)`.
16. **Derived metrics:** No table prefix. Can reference other metrics.
17. **SYNONYMS:** `WITH SYNONYMS = (...)` — same pattern on tables, facts, dimensions, and metrics.
18. **Same expression name on different entities is fine** (e.g., both CUSTOMER_DIM and WAREHOUSE_DIM can have dimension `REGION`).
19. **Story-critical ratios must be single-table metrics.** A ratio that the demo story depends on (e.g. "% of calls to Tier 1 HCPs") must exist as a column on the fact table, not computed as a cross-table expression in the metric. Denormalize the segment/flag onto the fact in GOLD during Phase 2/3, then create the metric as a simple aggregate. This prevents wrong-grain cross-table metric bugs.

### Table Alias Example

```sql
TABLES (
  DATE_DIM AS <DB>.GOLD.DIM_DATE PRIMARY KEY (DATE_KEY),
  CUSTOMER_DIM AS <DB>.GOLD.DIM_CUSTOMER PRIMARY KEY (CUSTOMER_KEY),
  PRODUCT_DIM AS <DB>.GOLD.DIM_PRODUCT PRIMARY KEY (PRODUCT_KEY),
  SALES_FACT AS <DB>.GOLD.FACT_SALES PRIMARY KEY (SALES_KEY),
  PREDICTIONS AS <DB>.ML.DEMAND_PREDICTIONS,
  MODEL_PERF AS <DB>.ML.MODEL_PERFORMANCE_SUMMARY
)
```

### Metrics Examples

```sql
METRICS (
  SALES_FACT.TOTAL_REVENUE AS SUM(SALES_FACT.F_REVENUE)
    comment = 'Total revenue',
  SALES_FACT.TOTAL_CASES AS SUM(SALES_FACT.F_CASES)
    comment = 'Total cases sold',
  SALES_FACT.AVG_MARGIN_PCT AS AVG(SALES_FACT.F_MARGIN_PCT)
    comment = 'Average margin percentage',
  SALES_FACT.ORDER_COUNT AS COUNT(SALES_FACT.F_CASES)
    comment = 'Number of orders',
  -- Derived metric (no table prefix)
  REVENUE_PER_CASE AS SUM(SALES_FACT.F_REVENUE) / NULLIF(SUM(SALES_FACT.F_CASES), 0)
    comment = 'Revenue per case'
)
```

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
- [ ] **comment** on every table, fact, dimension, and metric (lowercase `comment`)
- [ ] **15-25 METRICS** covering all key business measures, including derived cross-table metrics
- [ ] **AI_SQL_GENERATION** with detailed table usage guide (bare string syntax)
- [ ] **A VQR for every plan question (8-20)** with first 4 marked ONBOARDING_QUESTION TRUE
- [ ] **AI_QUESTION_CATEGORIZATION** with guardrails
- [ ] **ML table dimensions** — MODEL_PERFORMANCE_SUMMARY often has BRAND/CATEGORY directly; expose them as dimensions

### Facts vs Dimensions

- **Facts**: Numeric columns that will be aggregated (SUM, AVG, COUNT). Revenue, quantities, costs, percentages, scores.
- **Dimensions**: Categorical/descriptive columns for GROUP BY and filtering. Names, types, categories, dates, statuses, flags.

### VQR Rules

```sql
AI_VERIFIED_QUERIES (
  <VQR_NAME> AS (
    QUESTION '<natural language question>?'
    VERIFIED_AT <unix_timestamp_seconds>
    ONBOARDING_QUESTION TRUE  -- first 4 become sample questions
    VERIFIED_BY '(ANALYST = ''<user_email>'')'
    SQL '<full SQL query using physical table names, not aliases>'
  ),
  ...
)
```

- Use fully qualified physical table names (e.g., `DEMO_DB.GOLD.FACT_SALES`), not semantic view aliases
- VQR clause order: QUESTION, VERIFIED_AT, ONBOARDING_QUESTION, VERIFIED_BY, SQL — this order is mandatory
- Include proper JOINs, GROUP BY, ORDER BY
- **Test every VQR SQL independently before including** — execute it and verify the result matches the known test value from Phase 3
- Mark first 4 as `ONBOARDING_QUESTION TRUE`
- Include a VQR for every plan question (8-20)
- **Use the SV generator** (`assets/sv_generator.py`) to avoid manual quoting — each VQR is held once, the generator handles `'` → `''` escaping

### Testing Before Deploy

Before running the full CREATE SEMANTIC VIEW:

1. **Compile-check a minimal skeleton first** with `only_compile=true`. This isolates syntax problems fast:
```sql
CREATE OR REPLACE SEMANTIC VIEW <DB>.ANALYTICS.<SV>
  TABLES (
    F AS <DB>.GOLD.<FACT> PRIMARY KEY (<PK>) comment = 'main fact'
  )
  FACTS ( F.<MEASURE> AS <MEASURE> comment = 'measure' )
  DIMENSIONS ( F.<DIM_COL> AS <DIM_COL> comment = 'dimension' )
  METRICS ( F.TOTAL AS SUM(F.<MEASURE>) comment = 'total' )
  comment = 'skeleton'
  AI_SQL_GENERATION 'Use F for all queries.'
  AI_VERIFIED_QUERIES (
    q1 AS (QUESTION 'test?' VERIFIED_AT 1700000000 ONBOARDING_QUESTION TRUE
           VERIFIED_BY '(ANALYST = ''test@co.com'')' SQL 'SELECT 1')
  );
```
2. **Column verification:** Run `DESCRIBE TABLE` for every table to confirm all column names exist.
3. **VQR validation:** Run every VQR SQL query independently — execute it and verify results match known test values from Phase 3. Use the SV generator (`assets/sv_generator.py`) to produce a `vqr_test.sql` batch file.
4. **Full compile check:** Run the complete CREATE with `only_compile=true` before executing.

### Analyst Answer Verification (story questions)

For each must-answer question from the spec's `## Story signals` table:
1. Run the question through `call_cortex_analyst` against the semantic view.
2. Execute the SQL that Analyst generates.
3. Compare the result to the known test value from Phase 3 data tests.
4. If the result is wrong, fix the semantic view model (add missing dimensions, fix metrics, add AI_SQL_GENERATION rules) before continuing.

This catches wrong-grain cross-table metric bugs that produce confidently wrong answers.

### Agent Smoke Test

After creating each agent, test with a text-only extraction:
```sql
SELECT f.value:text::STRING AS answer
FROM TABLE(FLATTEN(TRY_PARSE_JSON(SNOWFLAKE.CORTEX.DATA_AGENT_RUN(
  '<DB>.ANALYTICS.<AGENT>',
  $${"messages":[{"role":"user","content":[{"type":"text","text":"<question>"}]}],"stream":false}$$
):content)) f
WHERE f.value:type = 'text';
```
Test 2-3 sample questions per agent. If the payload is too large for inline display, query `:content` and filter `type='text'`.

### Common Pitfalls

1. **Phantom columns**: Referencing columns that don't exist in the physical table. Always verify column names with DESCRIBE TABLE first.
2. **Missing dimensions on ML tables**: MODEL_PERFORMANCE_SUMMARY often has BRAND/CATEGORY directly — expose them as dimensions (e.g., `PERF_BRAND`, `PERF_CATEGORY`).
3. **Wrong AS expression**: `AS` must be the physical column name/expression, not a display label.
4. **Syntax error on comment**: Must be lowercase `comment='...'` not `COMMENT = '...'`.
5. **Missing geographic/category columns**: Causes agent to fail on "by region" or "by brand" queries.

---

## 2. CREATE CORTEX SEARCH SERVICE (DDL)

### Unstructured Data Table Pattern

```sql
CREATE OR REPLACE TABLE <DB>.ANALYTICS.<DOCS_TABLE> (
  DOC_ID NUMBER AUTOINCREMENT,
  REPORT_TITLE VARCHAR,
  REPORT_TEXT VARCHAR,        -- The searchable text (300-800 words each)
  REPORT_TYPE VARCHAR,        -- Category for filtering
  REPORT_DATE DATE,
  CATEGORY VARCHAR,           -- Additional categorical filter
  AUTHOR VARCHAR
);
```

### Create Search Service

```sql
CREATE OR REPLACE CORTEX SEARCH SERVICE <DB>.ANALYTICS.<SERVICE_NAME>
  ON REPORT_TEXT
  ATTRIBUTES REPORT_TYPE, REPORT_DATE, CATEGORY
  WAREHOUSE = <WH>
  TARGET_LAG = '1 day'
AS (
  SELECT
    REPORT_TITLE,
    REPORT_TEXT,
    REPORT_TYPE,
    REPORT_DATE::VARCHAR AS REPORT_DATE,
    CATEGORY,
    AUTHOR
  FROM <DB>.ANALYTICS.<DOCS_TABLE>
);
```

### Key Rules

1. **ON column:** The main text column to search. Must be VARCHAR.
2. **ATTRIBUTES:** Columns you can filter on in search queries. Must be in the SELECT.
3. **Date columns:** Cast to VARCHAR in the SELECT (`REPORT_DATE::VARCHAR AS REPORT_DATE`).
4. **TARGET_LAG:** How often the index refreshes. '1 day' is fine for demos.
5. **WAREHOUSE:** Use the same warehouse as the rest of the demo.
6. The source table should have 10-20+ documents, each 300-800 words.
7. Use `CREATE OR REPLACE` for idempotent deployments.

---

## 3. CREATE AGENT (SQL DDL with YAML Specification)

### Syntax Pattern (Primary — YAML Specification)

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
      execution_environment:
        type: warehouse
        warehouse: '<WH>'
    <SearchToolName>:
      search_service: '<DB>.<SCHEMA>.<SEARCH_SERVICE>'
      max_results: '5'
      title_column: 'REPORT_TITLE'
    web_search:
      max_results: '10'
    code_execution:
      artifact_repositories:
        - 'SNOWFLAKE.SNOWPARK.PYPI_SHARED_REPOSITORY'
  $$;
```

### Alternative Syntax (Pure SQL — no YAML)

Some environments may not support the YAML `FROM SPECIFICATION` syntax. In that case, use the pure SQL syntax:

```sql
CREATE OR REPLACE AGENT <DB>.ANALYTICS.<AGENT_NAME>
  COMMENT = '<description>'
  PROFILE = (
    display_name = '<Display Name>',
    avatar = 'SparklesAgentIcon',
    color = '<brand_color>'
  )
  MODEL = 'claude-opus-4-8'
  TOOLS = (
    <AnalystToolName> = TOOL_SPEC(
      type => 'cortex_analyst_text_to_sql',
      description => '<what data this queries>'
    ),
    <SearchToolName> = TOOL_SPEC(
      type => 'cortex_search',
      description => '<what content this searches>'
    ),
    data_to_chart = TOOL_SPEC(
      type => 'data_to_chart',
      description => 'Generates visualizations from data'
    ),
    code_execution = TOOL_SPEC(
      type => 'code_execution'
    ),
    web_search = TOOL_SPEC(
      type => 'web_search'
    )
  )
  TOOL_RESOURCES = (
    <AnalystToolName> = (
      semantic_view => '<DB>.ANALYTICS.<SEMANTIC_VIEW_NAME>',
      execution_environment => (type => 'warehouse', warehouse => '<WH>')
    ),
    <SearchToolName> = (
      search_service => '<DB>.ANALYTICS.<SEARCH_SERVICE_NAME>',
      max_results => 5,
      title_column => 'REPORT_TITLE'
    ),
    web_search = (max_results => 10),
    code_execution = (
      artifact_repositories => ['SNOWFLAKE.SNOWPARK.PYPI_SHARED_REPOSITORY']
    )
  )
  INSTRUCTIONS = (
    response => '<response instructions with customer context>',
    orchestration => '<tool selection instructions>',
    sample_questions => [
      (question => '<Question 1>'),
      (question => '<Question 2>'),
      (question => '<Question 3>'),
      (question => '<Question 4>')
    ]
  );
```

### Key Rules

1. **PROFILE:** In YAML spec, must be a JSON string (single-quoted). In SQL syntax, uses tuple format.
2. **models.orchestration:** Use `auto` to let Snowflake pick the best model. In SQL syntax, `MODEL = 'claude-opus-4-8'` is the recommended explicit choice.
3. **5 tools minimum:** cortex_analyst_text_to_sql, cortex_search, data_to_chart, code_execution, web_search.
4. **tool_resources keys must match tool names exactly.**
5. **semantic_view / search_service:** Fully qualified names: `DB.SCHEMA.OBJECT_NAME`.
6. **Response instructions:** Include customer-specific context — key metrics, brands, terminology. The agent should sound knowledgeable about the customer's business.
7. **Orchestration instructions:** Tell the agent when to use each tool. Example: "Use <AnalystToolName> for all quantitative data questions. Use <SearchToolName> for market trends, competitive intelligence, and qualitative context. For questions combining data with context, use both tools. Try to include a high-quality graph or chart with each response."
8. **sample_questions:** 4 questions that showcase the demo's best capabilities.
9. **No token/budget limits for demos** — do not set max_tokens or query limits.
10. **Tool naming:** Use descriptive names — `SalesAnalyst`, `MarketIntel`, `SupplyChainSearch`. Not `tool1`, `search`, `data`.

### Grants to functional roles

Only when Standard RBAC ran (Phase 2b). Data access already comes from the access roles; on scratch, `ANALYTICS_R` future grants (inside `ANALYTICS_RW` for ENGINEER) also cover these objects, so the explicit grants below are a belt-and-braces step that also works on BYO and on objects created before Phase 2b.

```sql
-- AI objects: grant to BOTH functional roles (they are never granted to each other)
GRANT SELECT, REFERENCES ON SEMANTIC VIEW <DB>.ANALYTICS.<SV> TO ROLE <DB>_ANALYST;
GRANT SELECT, REFERENCES ON SEMANTIC VIEW <DB>.ANALYTICS.<SV> TO ROLE <DB>_ENGINEER;
GRANT USAGE ON CORTEX SEARCH SERVICE <DB>.ANALYTICS.<CSS> TO ROLE <DB>_ANALYST;    -- if Cortex Search
GRANT USAGE ON CORTEX SEARCH SERVICE <DB>.ANALYTICS.<CSS> TO ROLE <DB>_ENGINEER;   -- if Cortex Search
GRANT USAGE ON AGENT <DB>.ANALYTICS.<COMPANY>_AGENT TO ROLE <DB>_ANALYST;
GRANT USAGE ON AGENT <DB>.ANALYTICS.<COMPANY>_AGENT TO ROLE <DB>_ENGINEER;
GRANT USAGE ON AGENT <DB>.ANALYTICS.<COMPANY>_<ROLE>_AGENT TO ROLE <DB>_ANALYST;   -- if role-scoped agent
GRANT USAGE ON AGENT <DB>.ANALYTICS.<COMPANY>_<ROLE>_AGENT TO ROLE <DB>_ENGINEER;  -- if role-scoped agent
```

Do not grant database, schema or table privileges here; that belongs to build-rbac. If Standard RBAC was not ticked, skip this block and note it in the Phase 5 outputs.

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
| Semantic view syntax error on `COMMENT` | Used uppercase `COMMENT =` instead of lowercase | Change to lowercase `comment = '...'` throughout |
| `ai_sql_generation` parse error | Used tuple syntax instead of bare string | Use `AI_SQL_GENERATION '<instructions>'` (bare string, no equals, no tuple) |
| Agent spec validation error | Invalid YAML in specification | Check indentation, ensure tool names match between tools and tool_resources |
| `Object does not exist` on search service | Search service hasn't finished building | Wait a few minutes, then check with `DESCRIBE CORTEX SEARCH SERVICE` |
| VQR SQL fails | Query references aliases instead of physical tables | Use fully qualified table names in VQR SQL |
| Agent returns empty/wrong results | Semantic view missing columns or VQRs for the question type | Add missing columns/VQRs, test via Cortex Analyst directly first |
