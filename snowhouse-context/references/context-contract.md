# Context contract: harvested_context.json → demo spec (Phase 0S)

One local file, `{workdir}/snowhouse/harvested_context.json`, carries everything later phases need. It follows the semantic-harvester `harvested_context.json` shape with demo-builder fields added, so a semantic-harvester or semantic-skills project can read it too. Later phases read the **spec** summary first and open the JSON only for column-level detail.

## harvested_context.json

```json
{
  "metadata": {
    "source": "snowhouse_query_mining",
    "salesforce_account": "<name as in Salesforce>",
    "deployment": "<deployment>",
    "account_id": 0,
    "window_days": 30,
    "mined_on": "<YYYY-MM-DD>",
    "tools": [{"tool": "Tableau", "share_pct": 61.0}, {"tool": "(untagged)", "share_pct": 20.0}],
    "patterns_scanned": 0,
    "patterns_kept": 0,
    "focus_terms": []
  },
  "tables": [
    {
      "source_fqn": "<DB>.<SCHEMA>.<TABLE>",
      "name": "<TABLE>",
      "kind": "fact | dimension",
      "grain": "one row per <business event>",
      "usage_weight": 0,
      "columns": [
        {"name": "<COL>", "type": "NUMBER | TEXT | DATE | TIMESTAMP_NTZ | BOOLEAN | FLOAT", "nullable": true,
         "role": "primary_key | foreign_key | measure | dimension | date | attribute",
         "references": "<TABLE>.<COL>", "sample_values": ["<literal seen in queries>"]}
      ]
    }
  ],
  "relationships": [
    {"from_table": "<FACT>", "from_column": "<FK>", "to_table": "<DIM>", "to_column": "<PK>", "type": "many_to_one", "confidence": "mined | inferred"}
  ],
  "metrics": [
    {"name": "<alias as the BI tool names it>", "expression": "SUM(<COL>)", "table": "<FACT>",
     "additivity": "additive | non_additive | semi_additive", "non_additive_by": null, "pattern_count": 0}
  ],
  "computed_dimensions": [{"name": "<alias>", "table": "<T>", "expression": "CASE WHEN ... END"}],
  "common_filters": [{"column": "<T>.<COL>", "values": ["<v>"], "frequency_pct": 0, "use": "ai_sql_generation default | dimension"}],
  "time": {"default_grain": "month", "date_columns": ["<FACT>.<DATE_COL>"], "fiscal_hint": null},
  "report_catalog": [{"tool": "<tool>", "family": "<report / workbook name>", "patterns": 0, "users": 0, "scheduled": false}],
  "usage_shape": {
    "app_tabs": [{"name": "<business name>", "from_family": "<report family>", "kpis": ["<metric>"]}],
    "agent_workflows": [{"name": "<W1>", "steps": ["<question A>", "<question B>"], "evidence": "<n> journeys"}],
    "scheduled_reports": [{"family": "<name>", "cadence": "daily 07:00"}]
  },
  "eval_queries": [
    {"id": "Q01", "question": "<business question>", "source_qph": "<hash>", "metric": "<name>",
     "dimensions": ["<dim>"], "filters": ["<col = v>"], "exec_count": 0}
  ],
  "other_focus_areas": [{"tables": ["<T>"], "usage_weight": 0}],
  "gaps": ["<hot table with no schema>", "<metric with unknown column>"]
}
```

Rules: no user names or emails anywhere (hashed keys only, and only where needed); `sample_values` come only from literals inside the customer's query text; `eval_queries` have no SQL (the pattern text stays in `mined_patterns.sql`, keyed by `source_qph`).

## Spec `## Snowhouse context` (summary written to the spec)

```markdown
## Snowhouse context
- Salesforce account: <name> · target: <deployment>/<account id> (local only; never in customer-facing outputs)
- Window: <30> days, mined <date> · tools: <Tableau 61%, untagged 20%, ...>
- Patterns: <kept> of <scanned> · tables kept: <n> (other focus areas: <n>)
- Tables (real names, mirrored with synthetic rows):
  - <SCHEMA.TABLE> — fact, <grain>, <n> cols, weight <w>
  - <SCHEMA.TABLE> — dimension, key <COL>
- Relationships: <FACT.FK → DIM.PK>, ... (<mined/inferred>)
- Metrics: <alias = SUM(COL)>, ... · computed dims: <alias>, ...
- Common filters: <COL in (v1, v2) 64%>, ...
- Time: default grain <month>; date columns <...>
- Usage shape: app tabs <...>; agent workflows <...>; scheduled reports <...>
- Top questions: 1. <...> 2. <...> (full list: harvested_context.json → eval_queries)
- Files: {workdir}/snowhouse/harvested_context.json, {workdir}/snowhouse/mined_patterns.sql (local only)
```
No SQL text in the spec. Keep it under ~60 lines; the JSON holds the detail.

## How each phase uses it

| Phase | Reads | Does |
|---|---|---|
| 1 Research | Salesforce account name | Light pass: company, industry, personas, brand; skip tech-stack discovery |
| 1.5 Plan | spec summary | GOLD tables = kept tables (real names, key columns); sample questions = top `eval_queries`; app pages = `usage_shape.app_tabs`; story signals seeded from `common_filters` and the heaviest dimensions |
| 2 Generate data | JSON `tables`, `relationships`, `sample_values`, `time` | DDL from real column names/types; synthetic rows only; categories from `sample_values` |
| 5 AI layer | JSON `metrics`, `computed_dimensions`, `common_filters`, `eval_queries` | SV metrics and synonyms from aliases; default filters into AI instructions; VQRs = rewritten top patterns |
| 7 App | `usage_shape` | Tab names and KPIs |
| 6 Architecture | `metadata.tools`, table source schemas | Sources column = BI tools + source schemas, "mirrored, synthetic rows" |
| F Storyline | `metadata`, `report_catalog` | "Built from your N most-run query patterns across <tools>" (no identifiers) |

## Leak check

Customer-facing outputs (storyline, app, architecture diagram, agent instructions, setup SQL) must not contain the deployment, account id, account locator, organization name, Salesforce id, any `@` address or any `U…` user key. Before the final summary, grep the workdir's customer-facing files:
```bash
grep -rnE '<deployment>|<account_id>|<locator>|<org_name>|001[0-9A-Za-z]{12}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}|\bU[0-9a-f]{6}\b' \
  {workdir}/{customer}_demo_storyline.md {workdir}/demo-architecture.html {workdir}/{customer}_demo_setup.sql {workdir}/app/app {workdir}/app/components {workdir}/app/lib
```
Any hit: remove it and re-run. The customer's own table and column names are expected and fine.
