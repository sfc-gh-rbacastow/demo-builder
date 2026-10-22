---
name: demo-builder
description: "Build end-to-end Snowflake demo environments for SE customer engagements, either from scratch (company research, synthetic data generated directly into GOLD, optional RAW→GOLD Dynamic Table transforms, governance) or on top of existing customer databases (bring your own data). Produces semantic views, Cortex Search, Cortex Agents, and a branded React app on Snowflake App Runtime. Use when: building a new customer demo, creating demo data, scaffolding a demo environment, building a demo on existing databases, rolling out a customer proof-of-concept. Triggers: demo-builder, build demo, create demo, new demo, customer demo, roll out demo, scaffold demo, demo for customer, SE demo, demo on my database, bring your own data demo."
---

# Demo Builder

Build production-quality Snowflake demo environments for SE customer engagements. Scratch path: synthetic data generated directly into GOLD tables (RAW → SILVER → GOLD Dynamic Tables are an optional component), masking policies, semantic view, Cortex Search, Cortex Agents, a branded React app, and architecture diagrams. BYO path: the same AI layer and app built on the user's existing gold-layer databases.

## When to Use

- SE needs a realistic, branded demo environment for a named customer or prospect
- User has existing Snowflake database(s) and wants a semantic view, agents, and app built on them
- User wants a reproducible setup/teardown runbook for a demo

Not for: a standalone semantic view or agent on production data with no demo context (use the bundled semantic-view / cortex-agent skills).

## Components

Each phase is its own skill. This file only runs intake, launches background work, sequences phases and assembles the result. All state lives in the demo spec (`shared/demo-spec.md` format) at `{workdir}/{customer}_demo_spec.md`; conventions and defaults are in `shared/conventions.md`.

| Phase | Skill | Runs |
|---|---|---|
| 0 | `shared/byo-introspection.md` | BYO only |
| 1 | `research-company/SKILL.md` | if Company research; **inline** (not background) |
| 2 | `generate-data/SKILL.md` | scratch |
| 3 | `transform-govern/SKILL.md` | scratch, always; 3.1-3.2 only if transforms |
| 4 | `build-ml/SKILL.md` | if ML pipeline |
| 5 | `build-ai-layer/SKILL.md` | always (STOP 2) |
| 6 | `build-architecture/SKILL.md` | if Architecture diagrams; background, starts after research |
| 7 | `build-demo-app/SKILL.md` | if React app; last; 7a scaffold in background after research |

Orchestration rule: before each phase, check that its `Requires:` line is satisfied by the spec. If anything is missing, stop and report it. Never pass context through conversation memory: phases read and write the spec.

After every phase, run the verification gate (`shared/verification.md`). On failure: mark the phase failed in its `### Phase N` subsection, redo it once inline, re-verify; if it still fails, stop and tell the user exactly what failed and why.

## Phase Timing

Log a start and end timestamp for every phase in the SQL log header (see `shared/sql-runbook.md` § Phase timing). This lets us compare parallel vs sequential run times later. For background agents, write the start line when the agent is launched and the end line when its output is received.

## Step 0: Intake (STOP 1 of 3)

Skip anything already answered in the user's first message. If the user says "defaults", ask only for the company name and use every default in `shared/conventions.md`. Use at most two `ask_user_question` calls:

**(a) Main form:**
- **Path:** Build from scratch [default if a company is named] | Bring your own data [default if a database is named]; BYO also asks for the database name(s)
- **Data size** (scratch): small (~5K) | medium (~50-200K) [default] | large (500K+)
- **Components** (multiSelect; [x] = default ON): [x] Company research · [x] Cortex Search · [x] Role-scoped agent (1) · [x] Architecture diagrams · [x] React app · [ ] ML pipeline · [ ] RAW→GOLD transforms (RAW + Dynamic Tables + RAW tests; default = generate GOLD directly) · [ ] SILVER layer (only with transforms) · [ ] PII masking (financial masking is always on) · [x] Full data-test suite (untick for core)
- **Focus** (only if the company has multiple business units): default = primary division

**(b) Optional details form** (skip on "defaults"; every field pre-filled with its default): database name, warehouse size, workdir, history length, key source systems, demo audience/roles, role-scoped agent persona, 3-5 must-answer questions, search doc types, app title, template, tabs, brand colors, logo source, tone/tagline, current-state source systems, include future state.

**Runtime detection** (before writing the spec): follow `shared/conventions.md` § Runtime detection. Check the `Platform` from the CoCo `<env>` block: `darwin`/`win32` → `local`; `linux` → `snowflake`. If ambiguous, ask once (this is part of STOP 1). When `snowflake`: tell the user plainly that there is no persistent local filesystem, so artifacts will be saved to `@<DB>.PUBLIC.ARTIFACTS` — list them: demo spec, research brief, SQL log, setup + teardown SQL, test queries, current/future architecture HTML, and the app source (zipped) plus the deployed app URL.

Then write `{workdir}/{customer}_demo_spec.md` from the `shared/demo-spec.md` template, including `Runtime` and `Artifact stage`. Fields marked "from research" stay `pending-research` until the brief lands. Echo the spec path and a one-line summary. This is the only stop before Phase 5; no later phase asks for anything intake could have collected.

**Environment setup** (immediately after intake, before Phase 1 and background launches): if `Runtime: snowflake`, run:
```sql
CREATE STAGE IF NOT EXISTS <DB>.PUBLIC.ARTIFACTS
  DIRECTORY = (ENABLE = TRUE)
  ENCRYPTION = (TYPE = 'SNOWFLAKE_SSE')
  COMMENT = 'demo-builder artifacts';
```
Log it under `-- Phase 0: Environment setup` in the SQL log with start/end timestamps.

## Phase 1: Company Research (INLINE)

If Company research = ON, run `research-company/SKILL.md` **inline in the main session** immediately after intake and environment setup. Do NOT run it as a background agent. This ensures the research brief, brand colors, logo, personas, and source systems are written to the spec before any other phase reads them.

After research completes and the spec is updated, THEN launch background agents (see Execution Model below).

BYO: run `shared/byo-introspection.md` instead, then go to Phase 5.

## Execution Model (MANDATORY)

Background agents are launched AFTER Phase 1 research is written to the spec (or skipped). This guarantees brand colors, logo, source systems, and personas are available — a subagent is only launched once ALL its inputs exist.

### Subagent rules

1. **Subagents must NOT write files.** They return output text in their final message; the main session writes to `{workdir}`. This prevents silent failures from lost file-tool access.
2. **Every brief must be fully self-contained.** The subagent receives everything it needs — no inputs from conversation memory, no reading the spec for values the main session already has. Include: customer name, database, warehouse, connection, workdir, branding (colors, logo path, tone), source systems, personas, focus, and every other value the child skill requires. Specify the exact output format to return.
3. **Tell every subagent:** "Do not ask the user or the main session anything. If you cannot complete the task, return `FAILED: <reason>` as your final message rather than waiting."
4. **Never end a turn while subagents are running.** At join points, use `agent_output` with `wait=true` (timeout 120s). On timeout or error, fall back to doing the work inline.
5. **Never say "I'll let you know when they finish."** Either wait for them or fall back.
6. **Before every user stop** (STOP 2 and STOP 3), poll all running background agents with `agent_output` (wait=false) and report their state.
7. Never run two subagents that write the same Snowflake object or spec subsection.
8. Every subagent returns its SQL statements; the main session appends them to the SQL log with start/end timestamps.
9. If a background agent fails or times out, do the work inline and note the failure in the phase's `### Phase N` subsection.

### Background launches (after research is done)

Launch with the `task` tool using `run_in_background: true` in a SINGLE message:

**Architecture diagrams** (only if ON):
```
You are generating architecture diagrams for a {customer} demo.

Task: follow the workflow in build-architecture/SKILL.md to produce two HTML files: current-state and future-state architecture diagrams.

Inputs (everything you need — do not read the spec):
- Customer: {customer}
- Database: {db}
- Warehouse: {wh}
- Focus: {focus}
- Source systems: {source_systems from spec}
- Brand colors: primary {brand_primary}, nav {brand_nav_bg}, accent {brand_accent}
- Logo: {logo_path}
- Schemas built: {GOLD, ANALYTICS, ...}
- Transforms: {on|off}
- ML: {on|off}
- Cortex Search: {on|off}
- Architecture reference: read build-architecture/references/architecture-html.md

Output format: return TWO clearly delimited blocks in your final message:
===CURRENT_STATE_HTML===
<the full HTML>
===END===
===FUTURE_STATE_HTML===
<the full HTML>
===END===

Do NOT write any files. Do not ask the user or main session anything. If you cannot complete, return FAILED: <reason>.
```

**App scaffold + branding** (only if React app = ON):
```
You are scaffolding a branded demo app for {customer}.

Task: follow build-demo-app/SKILL.md Steps 7.1-7.2. Copy the template from build-demo-app/assets/app-template/, fill all placeholders, apply branding. No API routes, no agent wiring, no deploy.

Inputs (everything you need):
- Customer: {customer} (uppercase: {CUSTOMER_UPPER})
- App title: {app_title}
- App subtitle: {app_subtitle}
- Database: {db}
- Warehouse: {wh}
- Username: {username}
- Brand colors: primary {brand_primary}, nav {brand_nav_bg}, accent {brand_accent}
- Logo filename: {logo_file}
- Chat storage key: {customer_lower}-chat-history
- Workdir: {workdir}
- Template dir: <SKILL_DIR>/build-demo-app/assets/app-template/

Output format: return a JSON object listing every file you would write under {workdir}/app/ and the placeholder values you used:
{"files_written": ["app.yml", "app/globals.css", ...], "placeholders": {"APP_TITLE": "...", "BRAND_PRIMARY": "...", ...}}

Do NOT write any files to {workdir}. Do not ask the user or main session anything. If you cannot complete, return FAILED: <reason>.
```

**Search docs** (only if Cortex Search = ON, launched after Phase 2):
```
You are generating unstructured search documents for the {customer} demo.

Task: follow build-ai-layer/SKILL.md Step 5.2. Generate documents from the {gold_or_raw} layer tables, in the formats: {search_doc_types}.

Inputs:
- Customer: {customer}
- Database: {db}
- Warehouse: {wh}
- Connection: {connection}
- Tables: {list of GOLD or RAW tables from Phase 2 outputs}
- Search doc types: {types from spec}
- Document count target: {based on data size}

Output format: return the documents as a JSON array:
[{"filename": "...", "content": "..."}, ...]

Do NOT write any files. Do not create the search service. Do not ask the user or main session anything. If you cannot complete, return FAILED: <reason>.
```

## Phase Order

GOLD-direct (default) and RAW→[SILVER]→GOLD (transforms ON) are alternatives; a run takes exactly one.

```
Step 0 Intake ─► write spec                                  STOP 1 of 3
  ├─► 1 research (INLINE) ─► fills spec                      (before any bg)
  │     ├─► [bg] 6 architecture HTML (research is done)
  │     └─► [bg] 7a app scaffold + branding (research is done)
  ├─► [BYO] 0 introspection ─► 5
  └─► 2 generate-data
        default:    GOLD dims ─► GOLD facts                   (no RAW/SILVER)
        transforms: RAW dims ─► RAW facts ─► 2.4 RAW tests     (no GOLD objects)
          ├─► [bg] 5a search docs
          └─► 3 transform-govern (always)
                default:    3.3 masking ─► 3.4 GOLD tests
                transforms: [3.1 SILVER] ─► 3.2 GOLD DTs ─► 3.3 masking ─► 3.4 GOLD tests
                  └─► [4 ML if ticked]
                        └─► 5 SV + agents proposal            STOP 2 of 3
                              └─► SV ─► search svc (join 5a) ─► agents
                                    └─► 6 architecture (join [bg]; main writes files)
                                          └─► 7 app: routes, build, deploy (join 7a; LAST)
                                                └─► runbook + final review   STOP 3 of 3
```

Skip rules: Company research OFF → no Phase 1. ML OFF → skip 4. Cortex Search OFF → skip 5a and the search service. Architecture OFF → skip 6. React app OFF → skip 7a and 7. Transforms OFF → no RAW/SILVER, skip 2.4, 3.1, 3.2. SILVER needs transforms. Phase 3 is never skipped on scratch.

## Stopping Points

Three stops, no more:
- ✋ Step 0: intake (one or two `ask_user_question` calls)
- ✋ Step 5.1a in `build-ai-layer`: combined semantic view + agents proposal
- ✋ Final review: below

Everything else shows results inline and continues. Stop early only if a verification gate fails after retry and can't be fixed without the user, or a phase's Requires are missing.

**Before every stop:** poll all background agents with `agent_output` (wait=false) and report their state.

## Final Assembly and Review (STOP 3 of 3)

**Join all background agents first.** For each running agent, call `agent_output` with `wait=true` (timeout 120s). On timeout, do the work inline. Write any returned content (architecture HTML, app scaffold output) to `{workdir}` from the main session. Log end timestamps for each.

Assemble `{customer}_demo_setup.sql` and `{customer}_demo_teardown.sql` from `{workdir}/{customer}_sql_log.sql` using `shared/sql-runbook.md`. On BYO the teardown never drops the user's databases. For scratch builds with `Runtime: snowflake`, add `DROP STAGE IF EXISTS <DB>.PUBLIC.ARTIFACTS;` to the teardown. For BYO, add it only if demo-builder created the stage (check the spec).

**Run the final verification gate:** check all expected files exist, all expected objects exist, no unfilled placeholders in the app.

**If `Runtime: snowflake`:** upload every artifact to the stage:
```sql
PUT file://{workdir}/{customer}_demo_spec.md @<DB>.PUBLIC.ARTIFACTS/spec/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_sql_log.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_demo_setup.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_demo_teardown.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_test_queries.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/research-{customer}.md @<DB>.PUBLIC.ARTIFACTS/research/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/current-state-architecture.html @<DB>.PUBLIC.ARTIFACTS/architecture/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/future-state-architecture.html @<DB>.PUBLIC.ARTIFACTS/architecture/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/app.zip @<DB>.PUBLIC.ARTIFACTS/app/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
```

Then run `LIST @<DB>.PUBLIC.ARTIFACTS;` and include the stage paths in the final summary.

Present in one message: the app URL and chatbot check, the architecture HTML paths (or stage paths), the runbook paths, the spec path, the stage listing (if hosted), and any failed or defaulted phases.

## Output

Scratch produces every item selected at intake; BYO produces 6-12.
1. Database with GOLD and ANALYTICS (+ RAW / SILVER / ML when ticked)
2. Synthetic data, 2-3 years, PK/FK declared: in GOLD by default, in RAW only with transforms
3. GOLD Dynamic Tables, only with transforms
4. Financial masking (+ PII if selected or detected) on every layer that exists
5. Analyst role with grants
6. Semantic view with 20+ VQRs
7. Cortex Search service (if selected)
8. General agent + role-scoped agent (if selected)
9. Current/future-state architecture HTML (if selected)
10. Branded React app on App Runtime (if selected), built last
11. `{customer}_demo_setup.sql`
12. `{customer}_demo_teardown.sql`

The demo spec at `{workdir}/{customer}_demo_spec.md` records everything and lets any phase be re-run alone.
