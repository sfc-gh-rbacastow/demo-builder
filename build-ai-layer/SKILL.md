---
name: build-ai-layer
description: "Child of demo-builder (Phase 5). Runs standalone given a demo spec .md path. Design and create the semantic view, Cortex Search service, and Cortex Agents (general + role-scoped) over a demo's GOLD tables. Use when: demo-builder reaches Phase 5, or user already has gold-layer tables and wants the AI layer only. Triggers: demo semantic view, demo agents, build ai layer, create demo agent, demo cortex search."
parent_skill: demo-builder
---

Requires: spec `## Intake` (Cortex Search, role-scoped agent, search doc types), `## Environment`, `## Personas & questions`, `## Plan`, and either `### Phase 3: Transform & govern` (scratch and Snowhouse; plus `### Phase 4: ML` if ticked) or `### Phase 0: BYO introspection` (BYO). Snowhouse path: also `{workdir}/snowhouse/harvested_context.json`.
Produces: semantic view, Cortex Search service (if ticked), general + role-scoped agents, granted to `{DB}_ANALYST` and `{DB}_ENGINEER` when Standard RBAC ran. Writes `### Phase 5: AI layer` and appends `-- Phase 5` SQL to the log.
Standalone: point me at a demo spec .md. Everything comes from the spec; nothing is taken from the conversation. Standalone without `## Plan`: draft one in demo-builder's Step 1.5 format and get it approved once before Step 5.1b.

# Build AI Layer (demo-builder Phase 5)

Create a semantic view, Cortex Search service, and Cortex Agents for a demo environment.

## When to Use

- Invoked by `demo-builder` after Phase 3/4 (scratch path) or Phase 0 BYO introspection (BYO path)
- User already has gold-layer tables and only wants the semantic view and agents

## Prerequisites

Read the demo spec. Do not rely on conversation memory, and do not ask for anything the spec already holds or that has a default in `../shared/conventions.md`:
- Database(s) and warehouse: `## Environment`
- Gold-layer tables: `### Phase 2` / `### Phase 3` outputs (scratch) or `### Phase 0` (BYO), including the table classification and FK graph; if the classification is absent, derive it from `SHOW PRIMARY KEYS` / `SHOW IMPORTED KEYS`
- Existing semantic view metadata, if any: `### Phase 0`
- Personas, role-scoped agent persona and must-answer questions: `## Personas & questions`
- Customer name: `## Intake`

**Load** `references/ai-layer.md` for semantic view, Cortex Search, and Cortex Agent DDL patterns.

## Workflow

### Step 5.1a: Check the approved plan against GOLD (no stop)

The plan in `## Plan` was approved at demo-builder Step 1.5 and fixes the semantic view and agent names. Do not ask the user anything here.

1. Analyze the gold tables: column names, data types, row counts, value distributions. Use the FK graph for joins; reuse definitions from any existing semantic view.
2. Run each plan question as SQL against GOLD. A question that can't be answered, or a metric or column that doesn't exist, gets fixed (nearest equivalent column or rewording) and recorded under `Plan deviations` in `### Phase 5`.
3. Map the plan to the structure:
   - Tables that become entities (dimensions and facts)
   - Columns that become dimensions vs. facts
   - Metrics with aggregation logic
   - Relationships to declare (from PK/FK constraints)
   - 4-6 sample VQRs
4. Draft the agents in the same pass (see Step 5.3a for what each agent needs).

**Snowhouse path:** build from `{workdir}/snowhouse/harvested_context.json` so the semantic view speaks the customer's language:
- **Metrics:** one per `metrics` entry, named after the BI alias (snake_case), with the alias text and close variants as synonyms; `additivity` drives `NON ADDITIVE BY`.
- **Computed dimensions:** each `computed_dimensions` CASE becomes a dimension expression.
- **Default filters:** each `common_filters` entry with `use: ai_sql_generation default` goes into the AI SQL generation instructions ("Unless asked otherwise, filter X = v").
- **VQRs:** the plan's sample questions come from `eval_queries`. For each, rewrite the mined pattern (`mined_patterns.sql`, keyed by `source_qph`) against the demo tables: same measures, group-bys and filter shape, demo table names, no literals the synthetic data lacks. Run it against GOLD; it must return rows before it becomes a VQR. Never copy mined SQL verbatim into the semantic view.
- **Time:** `time.default_grain` is the default grain in the AI instructions.

If the semantic view or an agent fails to compile, fix it under the normal retry rules and record the change as a deviation. Never stop to ask.

### Step 5.1b: Create semantic view

Build it using the DDL patterns in `references/ai-layer.md`, scoped to the approved plan: all relevant tables and columns, synonyms, sample values, and a VQR for every plan question.

- Always compile-check first with `only_compile=true`.
- If DDL syntax keeps failing, fall back to `SYSTEM$CREATE_SEMANTIC_VIEW_FROM_YAML`.
- Test 2-3 VQRs with `call_cortex_analyst` before declaring success.

### Step 5.2: Create unstructured data + Search Service

Generate the search documents in this phase (Step 5.2), then create the search service. Use the doc types from `## Intake`.

Otherwise, create unstructured content matched to the demo narrative:
- **Healthcare / senior living**: operations summaries, care quality reviews, market reports, compliance updates
- **Customer 360**: account manager notes, support ticket summaries, customer feedback
- **Financial**: analyst commentary, earnings call highlights, risk assessments
- **Supply chain**: vendor performance reviews, disruption alerts, warehouse audits
- **General**: an existing `NOTES` or `COMMENTS` text column also works

Create at least 10-20 documents of 300-800 words each, with specific numbers and actionable insights. For BYO, check for existing text columns before generating new content.

### Step 5.3a: Agent design (from the plan)

These agents are drafted at demo-builder Step 1.5 and approved there with the plan; build them as approved:

1. **General Analytics Agent** — wired to the full semantic view; broad system prompt ("You are an analytics assistant for {company}..."); 4 sample questions across the data; audience is any business user.
2. **Role-Scoped Agent** (1 by default, if selected at intake; 0 allowed) — same semantic view, narrower system prompt for a persona from `## Personas & questions` (role-scoped agent persona); 4 role-specific sample questions. Examples: Portfolio Manager (fintech), Store Operations (retail), Clinical Operations (healthcare).
3. Optionally propose more role-scoped agents if the data supports it.

No stop here. The agents come from the approved plan.

### Step 5.3b: Create agents

For each approved agent, use the DDL pattern in `references/ai-layer.md`:
1. `CREATE OR REPLACE AGENT` with the YAML specification
2. Wire `cortex_analyst_text_to_sql` to the semantic view
3. Wire `cortex_search` to the search service, if one was created
4. Include `data_to_chart`, `code_execution`, and `web_search` tools
5. Include the plan's `sample_questions`
6. Differentiate by system prompt, name (`{DB}.{SCHEMA}.{COMPANY}_AGENT` vs `{COMPANY}_{ROLE}_AGENT`), and PROFILE color

### Step 5.4: Grant AI objects to the functional roles

If `### Phase 2b: Standard RBAC` is done, grant the semantic view, search service and agents to both `{DB}_ANALYST` and `{DB}_ENGINEER` (the functional roles are never granted to each other) using `references/ai-layer.md` § Grants to functional roles. Then, as `{DB}_ANALYST` with `USE SECONDARY ROLES NONE`, run one `SEMANTIC_VIEW(...)` query to confirm access, and switch back. If Standard RBAC was not ticked, skip and note it.

Test each agent with 2-3 of its sample questions and report results. Append every executed statement to the SQL log under `-- Phase 5: AI layer` (see `../shared/sql-runbook.md`).

## Troubleshooting

### Semantic view DDL fails
1. `comment` must be lowercase: `comment = '...'`.
2. `AI_SQL_GENERATION` must be a bare string: `AI_SQL_GENERATION '<instructions>'` — NOT tuple syntax.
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

- None when run by demo-builder (the plan was approved at Step 1.5). Standalone without `## Plan`: one plan approval before Step 5.1b.

## Output

- Semantic view with a VQR for every plan question
- Cortex Search service over unstructured content (if selected)
- General agent plus a role-scoped agent if selected, each with sample questions
- Statements appended to the setup/teardown runbook

Write `### Phase 5: AI layer` to the spec: Status, semantic view FQN, search service FQN, agent FQNs, VQR count, test results.

Next: return to `demo-builder`, which runs Phase 6 (`build-architecture`) then Phase 7 (`build-demo-app`).
