---
name: build-ai-layer
description: "Child of demo-builder. Design and create the semantic view, Cortex Search service, and Cortex Agents (general + role-scoped) over a demo's GOLD tables. Use when: demo-builder reaches Phase 5, or user already has gold-layer tables and wants the AI layer only. Triggers: demo semantic view, demo agents, build ai layer, create demo agent, demo cortex search."
parent_skill: demo-builder
---

# Build AI Layer (demo-builder Phase 5)

Create a semantic view, Cortex Search service, and Cortex Agents for a demo environment.

## When to Use

- Invoked by `demo-builder` after Phase 3/4 (scratch path) or Step 0.2 (BYO path)
- User already has gold-layer tables and only wants the semantic view and agents

## Prerequisites

Expect this context from the parent skill. If invoked directly, collect it first:
- Database(s) containing gold-layer tables
- Table classification (fact / dimension / junction) and FK relationship graph
- Existing semantic view metadata, if any
- Target personas and the outcomes/questions the demo must answer
- Customer name and warehouse

**Load** `../references/ai-layer.md` for semantic view, Cortex Search, and Cortex Agent DDL patterns.

## Workflow

### Step 5.1a: Propose semantic view and agents together (single review)

1. Analyze the gold tables: column names, data types, row counts, value distributions. Use the FK graph for joins; reuse definitions from any existing semantic view.
2. Identify the **top 10-15 business questions** the data answers well, prioritizing the persona outcomes gathered earlier.
3. Map them to a proposed structure:
   - Tables that become entities (dimensions and facts)
   - Columns that become dimensions vs. facts
   - Metrics with aggregation logic
   - Relationships to declare (from PK/FK constraints)
   - 4-6 sample VQRs
4. Draft the agents in the same pass (see Step 5.3a for what each agent needs).

Present the semantic view design and the agent list together in one message:

> **Proposed Semantic View: `{CUSTOMER}_ANALYTICS_SV`**
>
> This semantic view would enable questions like:
> - "{question 1}" — uses {table1} joined to {table2}
> - "{question 2}" — aggregates {metric} by {dimension}
>
> **Entities:** {list} · **Key metrics:** {8-12} · **Key dimensions:** {list} · **Relationships:** {joins}
>
> **Proposed agents:** {name, audience, focus and 4 sample questions for each}
>
> Does this look right, or would you like to adjust the focus or the agents?

**MANDATORY STOPPING POINT** (the only stop in this skill): Wait for the user to accept, modify, or redirect the semantic view and agents together.

### Step 5.1b: Create semantic view

Build it using the DDL patterns in `../references/ai-layer.md`, scoped to the approved proposal: all relevant tables and columns, synonyms, sample values, 20+ VQRs.

- Always compile-check first with `only_compile=true`.
- If DDL syntax keeps failing, fall back to `SYSTEM$CREATE_SEMANTIC_VIEW_FROM_YAML`.
- Test 2-3 VQRs with `call_cortex_analyst` before declaring success.

### Step 5.2: Create unstructured data + Search Service

If a background subagent from the parent's Execution Model already generated and staged the documents, use those. Only create the search service here. Collect that subagent's output with `agent_output` first, and generate documents yourself only if it failed or produced nothing.

Otherwise, create unstructured content matched to the demo narrative:
- **Healthcare / senior living**: operations summaries, care quality reviews, market reports, compliance updates
- **Customer 360**: account manager notes, support ticket summaries, customer feedback
- **Financial**: analyst commentary, earnings call highlights, risk assessments
- **Supply chain**: vendor performance reviews, disruption alerts, warehouse audits
- **General**: an existing `NOTES` or `COMMENTS` text column also works

Create at least 10-20 documents of 300-800 words each, with specific numbers and actionable insights. For BYO, check for existing text columns before generating new content.

### Step 5.3a: Agent design (proposed in Step 5.1a)

These agents are drafted here and shown to the user in the combined Step 5.1a review:

1. **General Analytics Agent** — wired to the full semantic view; broad system prompt ("You are an analytics assistant for {company}..."); 4 sample questions across the data; audience is any business user.
2. **Role-Scoped Agent** (1 by default, if selected at intake; 0 allowed) — same semantic view, narrower system prompt for a persona from intake/research or Step 0.2; 4 role-specific sample questions. Examples: Portfolio Manager (fintech), Store Operations (retail), Clinical Operations (healthcare).
3. Optionally propose more role-scoped agents if the data supports it.

No separate stop here. The user already approved the agents in Step 5.1a.

### Step 5.3b: Create agents

For each approved agent, use the DDL pattern in `../references/ai-layer.md`:
1. `CREATE OR REPLACE AGENT` with the YAML specification
2. Wire `cortex_analyst_text_to_sql` to the semantic view
3. Wire `cortex_search` to the search service, if one was created
4. Include `data_to_chart`, `code_execution`, and `web_search` tools
5. Include the approved `sample_questions`
6. Differentiate by system prompt, name (`{DB}.{SCHEMA}.{COMPANY}_AGENT` vs `{COMPANY}_{ROLE}_AGENT`), and PROFILE color

Test each agent with 2-3 of its sample questions and report results. Append every executed statement to the SQL runbook (`../references/sql-runbook.md`).

## Troubleshooting

### Semantic view DDL fails
1. `comment` must be lowercase: `comment = '...'`.
2. `ai_sql_generation` must be a tuple: `ai_sql_generation = (INSTRUCTIONS => '...')`.
3. Run `DESCRIBE TABLE` on every referenced table. Phantom columns are the most common error.
4. Bisect: remove tables, metrics, or VQRs until it compiles, then re-add one at a time.
5. Fall back to `SYSTEM$CREATE_SEMANTIC_VIEW_FROM_YAML`.

### Agent creation fails
1. Check YAML indentation inside `$$ ... $$`.
2. `tool_resources` keys must exactly match tool `name` fields.
3. Confirm the semantic view and search service exist and the current role can access them.
4. Test `call_cortex_analyst` against the semantic view before wiring it into an agent.

### Agent returns bad or empty results
1. Query the semantic view directly with `call_cortex_analyst`. If Analyst fails, fix the semantic view.
2. Add VQRs for failing question patterns and recreate the view.
3. Missing "by X" answers usually mean a dimension column is missing.
4. If the agent picks the wrong tool, add explicit routing rules to its orchestration instructions.

### Cortex Search service not ready
1. `DESCRIBE CORTEX SEARCH SERVICE <DB>.<SCHEMA>.<NAME>` and check `num_rows_indexed`.
2. Initial indexing can take minutes; don't test search until it's done.
3. If `num_rows_indexed = 0`, confirm the source table has rows and the ON column is non-NULL VARCHAR.

## Stopping Points

- ✋ Step 5.1a: combined semantic view + agent proposal approved

## Output

- Semantic view with 20+ VQRs
- Cortex Search service over unstructured content (if selected)
- General agent plus a role-scoped agent if selected, each with sample questions
- Statements appended to the setup/teardown runbook

Next: return to `demo-builder`, which hands off to `build-demo-app`.
