# Agent and Search Service Patterns

## Cortex Search Service

### Table structure for unstructured data
```sql
CREATE TABLE <DB>.ANALYTICS.<DOCS_TABLE> (
  DOC_ID NUMBER AUTOINCREMENT,
  REPORT_TITLE VARCHAR,
  REPORT_TEXT VARCHAR,
  REPORT_TYPE VARCHAR,
  REPORT_DATE DATE,
  CATEGORY VARCHAR,
  AUTHOR VARCHAR
);
```

### Create search service
```sql
CREATE CORTEX SEARCH SERVICE <DB>.ANALYTICS.<SERVICE_NAME>
  WAREHOUSE = <WH>
  TARGET_LAG = '1 day'
  ON REPORT_TEXT
  ATTRIBUTES REPORT_TYPE, REPORT_DATE, CATEGORY
  AS (
    SELECT
      report_title,
      report_text,
      report_type,
      report_date::VARCHAR AS report_date,
      category
    FROM <DB>.ANALYTICS.<DOCS_TABLE>
  );
```

Note: Date columns must be cast to VARCHAR in the search service query.

## Cortex Agent Spec (Production Template)

This is the proven agent pattern from SLFB. Use this exact structure:

```sql
CREATE OR REPLACE AGENT <DB>.ANALYTICS.<AGENT_NAME>
  COMMENT = '<Customer> Intelligence Agent'
  PROFILE = (
    display_name = '<Customer> Intelligence',
    avatar = 'SparklesAgentIcon',
    color = '<brand_primary_color>'
  )
  MODEL = 'claude-opus-4-8'
  TOOLS = (
    <AnalystToolName> = TOOL_SPEC(
      type => 'cortex_analyst_text_to_sql',
      description => 'Queries <customer> data including sales, forecasts, predictions, and business metrics'
    ),
    <SearchToolName> = TOOL_SPEC(
      type => 'cortex_search',
      description => 'Searches <customer> market intelligence for industry trends, competitive analysis, and strategic insights'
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
      execution_environment => (type => 'warehouse', warehouse => '')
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
    response => 'You are the <Customer> Intelligence Agent. Provide specific numbers and time periods. <Add customer-specific context: key brands, channels, products, metrics, industry facts>.',
    orchestration => 'Use the <AnalystToolName> for all quantitative data questions. Use the <SearchToolName> for market trends, competitive intelligence, and qualitative context. For questions combining data with context, use both tools. Try to include a high-quality graph or chart with each response. Create rich, high-level visuals alongside every answer.',
    sample_questions => [
      (question => '<Question 1 relevant to use case>'),
      (question => '<Question 2>'),
      (question => '<Question 3>'),
      (question => '<Question 4>')
    ]
  );
```

### Key agent configuration rules
- **Model**: Always `claude-opus-4-8` — best for complex orchestration
- **No token/query limits**: Do not set max_tokens or query limits
- **5 tools minimum**: cortex_analyst, cortex_search, data_to_chart, code_execution, web_search
- **Response instructions**: Include specific facts about the customer (brands, channels, key metrics) so the agent sounds knowledgeable
- **Orchestration instructions**: Tell the agent when to use each tool
- **Sample questions**: 4 questions that showcase the demo's capabilities

### Agent tool naming
Use descriptive names, not generic ones:
- Good: `Analyst`, `MarketIntel`, `SalesData`, `SupplyChainSearch`
- Bad: `tool1`, `search`, `data`

### Granting access to analyst role
```sql
GRANT SELECT ON SEMANTIC VIEW <DB>.ANALYTICS.<SV> TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.ANALYTICS TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.GOLD TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON SCHEMA <DB>.ML TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL DYNAMIC TABLES IN SCHEMA <DB>.GOLD TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL TABLES IN SCHEMA <DB>.ML TO ROLE <CUSTOMER>_ANALYST;
GRANT SELECT ON ALL TABLES IN SCHEMA <DB>.ANALYTICS TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON DATABASE <DB> TO ROLE <CUSTOMER>_ANALYST;
GRANT USAGE ON WAREHOUSE <WH> TO ROLE <CUSTOMER>_ANALYST;
```
