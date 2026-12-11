---
name: demo-builder
description: "Build end-to-end Snowflake demo environments for SE customer engagements: from scratch (company research, synthetic data in GOLD, optional RAW → SILVER → GOLD Dynamic Tables pipeline, governance), on existing customer databases (bring your own data), or for an existing customer by mining their query patterns and schemas from Snowhouse and mirroring them with synthetic rows (Snowhouse mode, employees only). Produces semantic views, Cortex Search, Cortex Agents, and a branded React app on Snowflake App Runtime. Use when: building a customer demo, creating demo data, scaffolding a demo environment, building a demo on existing databases or from a customer's query patterns, rolling out a proof-of-concept. Triggers: demo-builder, build demo, create demo, new demo, customer demo, scaffold demo, demo for customer, SE demo, demo on my database, bring your own data demo, snowhouse demo, demo from query patterns, tear down the demo, clean up demo, delete demo, demo teardown."
---

# Demo Builder

Build production-quality Snowflake demo environments for SE customer engagements. Scratch path: synthetic data generated directly into GOLD tables (RAW → SILVER → GOLD Dynamic Tables are an optional component), tag-based governance (masking, row access checked directly against the functional roles), semantic view, Cortex Search, Cortex Agents, a branded React app, and architecture diagrams. BYO path: the same AI layer and app built on the user's existing gold-layer databases. Snowhouse path (existing customers, Snowflake employees with Snowhouse access): mine the customer's most-run query patterns, BI tools and table schemas from Snowhouse, then build the scratch pipeline with their real table, column and metric names over synthetic rows.

## When to Use

- SE needs a realistic, branded demo environment for a named customer or prospect
- User has existing Snowflake database(s) and wants a semantic view, agents, and app built on them
- The prospect is an existing Snowflake customer and the SE wants the demo to look like their own environment (Snowhouse path)
- User wants a reproducible setup/teardown runbook for a demo
- User wants to tear down or clean up a demo that demo-builder built (route straight to `teardown-demo/SKILL.md`; skip intake)

Not for: a standalone semantic view or agent on production data with no demo context (use the bundled semantic-view / cortex-agent skills).

## Components

Each phase is its own skill, run sequentially in the main session. No background agents or subagents. All state lives in the demo spec (`shared/demo-spec.md` format) at `{workdir}/{customer}_demo_spec.md`; conventions and defaults are in `shared/conventions.md`.

| Phase | Skill | Runs |
|---|---|---|
| 0 | `shared/byo-introspection.md` | BYO only |
| 0S | `snowhouse-context/SKILL.md` | Snowhouse only; then the scratch phases run on the mined context |
| 1 | `research-company/SKILL.md` | if Company research |
| 1.5 | § Step 1.5 Plan approval | always (STOP 2); speed run drafts it without stopping |
| 2 | `generate-data/SKILL.md` | scratch and Snowhouse |
| 2b | `build-rbac/SKILL.md` | if Standard RBAC (scratch after 2, BYO after 0) |
| 2c | `build-governance/SKILL.md` | if Governance (after GOLD exists: default after 2b, pipeline after 3.2); requires RBAC |
| 3 | `transform-govern/SKILL.md` | scratch and Snowhouse, always; 3.1-3.2 only if pipeline; no role/policy creation |
| 4 | `build-ml/SKILL.md` | if ML pipeline |
| 5 | `build-ai-layer/SKILL.md` | always; builds the approved plan, includes search docs + service; no stop |
| 7 | `build-demo-app/SKILL.md` | if React app; 7.1-7.4 in background from GOLD, 7.5 deploy after Phase 6 |
| 6 | `build-architecture/SKILL.md` | if Architecture diagrams; runs after Phase 5 (all data and AI objects exist) and before the app deploys, so the app ships with its Architecture page |
| F | `shared/demo-storyline.md` | always; finalizer after the final verification gate, before the final summary |
| T | `teardown-demo/SKILL.md` | on demand only ("tear down / clean up the demo"); never part of a build |

Orchestration rule: before each phase, check that its `Requires:` line is satisfied by the spec. If anything is missing, stop and report it. Never pass context through conversation memory: phases read and write the spec.

After every phase, run the verification gate (`shared/verification.md`). On failure: mark the phase failed in its `### Phase N` subsection, redo it once inline, re-verify; if it still fails, stop and tell the user exactly what failed and why. Speed run shrinks the gates (see § Speed run).

## Execution Rules

All phases follow `shared/execution-rules.md`: file-first execution for large SQL (write → PUT → EXECUTE IMMEDIATE FROM), no heredocs, row-count assertions after every INSERT, real-clock timestamps, background execution for long commands, parenthesized mixed AND/OR, compile-before-run, never re-run unchanged SQL, and SQL generation rules (alias-qualified joins, DTs over real base tables, CTAS for seed data). Read it before starting. Speed run relaxes some of these (see § Speed run).

## Phase Timing

Log a start and end timestamp for every phase in the SQL log header. Timestamps must come from `SELECT CURRENT_TIMESTAMP()::VARCHAR` or the system `date` command — never written by hand (see `shared/execution-rules.md` § 4).

## Step 0: Intake (STOP 1 of 2)

All inputs are gathered here. No later phase asks the user for anything except the plan approval (STOP 2, Step 1.5). The preflight snow CLI connection question (React app ON, browser-login or failing connection; `shared/templates/preflight.md` check 1) is part of STOP 1.

Skip anything already answered in the user's first message. If the user says "defaults", ask only for the company name and use every default in `shared/conventions.md`. If the user says "speed run", "quick" or "fast", set Speed run on without asking. Ask Speed run first, then use at most two `ask_user_question` calls for the form that matches the answer:

**Never merge or collapse options to fit the 6-option-per-question limit.** The split below is intentional; if a new component is added, move it to the question with fewer options or add a third question.

**Speed run question** — its own `ask_user_question` call, before any form (a form can't change its options from an answer in the same call): Off — full build with tests [default] | On — fastest build, skips most tests and checks (see § Speed run). Skip it if the first message already settled it.

**Speed run on → speed-run form** — one call instead of (a) and (b):
1. **Path:** Build from scratch [default] | Bring your own data | Existing customer (Snowhouse, needs the snowhouse connection and snow CLI); BYO also asks for the database name(s), Snowhouse for the Salesforce account name and optional focus terms (see § Snowhouse path)
2. **Build components** (multiSelect): [x] Company research · [ ] Cortex Search · [ ] Architecture diagrams · [ ] React app
3. **Data & governance** (multiSelect): [ ] Standard RBAC
4. **Focus** (only if the company has multiple business units): default = primary division

Not offered under speed run, and recorded as off in the spec: Role-scoped agent, Governance, Full data pipeline, ML pipeline, Full data-test suite. If the user later asks for one of these, say it's off under speed run and offer to switch speed run off (which re-runs intake with the normal form).

**Speed run off → normal form:**

**(a) Main form** — one `ask_user_question` call with up to 4 questions:
1. **Path:** Build from scratch [default if a company is named] | Bring your own data [default if a database is named] | Existing customer (Snowhouse; needs the snowhouse connection and snow CLI) [default if the user mentions Snowhouse or the customer's query patterns]; BYO also asks for the database name(s), Snowhouse for the Salesforce account name and optional focus terms (see § Snowhouse path)
2. **Build components** (multiSelect; [x] = default ON): [x] Company research · [ ] Cortex Search · [x] Role-scoped agent (1) · [x] Architecture diagrams · [x] React app
3. **Data & governance** (multiSelect; [x] = default ON): [x] Standard RBAC · [x] Governance (tags, masking, row access; requires RBAC) · [ ] Full data pipeline (RAW → SILVER → GOLD via Dynamic Tables) · [ ] ML pipeline · [x] Full data-test suite (untick for core)
4. **Focus** (only if the company has multiple business units): default = primary division

If Governance is ticked without Standard RBAC, auto-add Standard RBAC and note it in the spec echo: "Governance requires RBAC — Standard RBAC auto-selected."

**(b) Optional details form** (skip on "defaults"; every field pre-filled with its default): database name, warehouse size, data size (scratch; default medium), workdir, history length, key source systems, demo audience/roles, role-scoped agent persona, 3-5 must-answer questions, search doc types, app title, template, tabs, brand colors, logo source, tone/tagline.

**Runtime detection** (before writing the spec): follow `shared/conventions.md` § Runtime detection. Check the `Platform` from the CoCo `<env>` block: `darwin`/`win32` → `local`; `linux` → `snowflake`. If ambiguous, ask once (this is part of STOP 1). When `snowflake`: tell the user plainly that there is no persistent local filesystem, so artifacts will be saved to `@<DB>.PUBLIC.ARTIFACTS` — list them: demo spec, research brief, SQL log, setup + teardown SQL, test queries, architecture diagram HTML, and the app source (zipped) plus the deployed app URL.

Then write `{workdir}/{customer}_demo_spec.md` from the `shared/demo-spec.md` template, including `Runtime` and `Artifact stage`. Fields marked "from research" stay `pending-research` until the brief lands. Echo the spec path and a one-line summary. **If React app is ticked**, the echo must also state plainly that the app is **hosted in Snowflake on App Runtime, serverless**: an APPLICATION SERVICE on Snowpark Container Services with `compute_resource: SERVERLESS` (the default here, so a forgotten demo deploy stays cheap; it falls back to the managed compute pool if the CLI or account can't do serverless — see `build-demo-app/SKILL.md` Step 7.5). Deploy plus warm-up takes **about 5 minutes** before the URL responds. Include this warning verbatim: "Your mileage may vary on the app's appearance and usability. It depends on the quality and shape of the generated data."

**Step 0.5: Preflight** (immediately after writing the spec): run `shared/templates/preflight.md`. Check role, node, browser, and web search; when React app is ON, also the snow CLI connection (check 1), resolved within STOP 1 if it fails; on the Snowhouse path, also Snowhouse access (check 6), resolved within STOP 1. Record results in the spec. Report all gaps at once — do not stop on the first failure. If role is insufficient, stop. Other failures get fallbacks and continue.

**Environment setup** (immediately after preflight): create the ARTIFACTS stage on **every runtime** (it is needed for file-first execution of large SQL, not just artifact persistence):
```sql
CREATE STAGE IF NOT EXISTS <DB>.PUBLIC.ARTIFACTS
  DIRECTORY = (ENABLE = TRUE)
  ENCRYPTION = (TYPE = 'SNOWFLAKE_SSE')
  COMMENT = 'demo-builder artifacts';
```
The DB must exist first, so on scratch this runs after Phase 2.1 (CREATE DATABASE), not here. On BYO the DB already exists, so create the stage now. Log it under `-- Phase 0: Environment setup` in the SQL log with real timestamps (see `shared/execution-rules.md` § 4).

BYO: run `shared/byo-introspection.md`, then Phase 2b (if Standard RBAC), then Phase 2c (if Governance), then Phase 5.

### Snowhouse path

For an existing Snowflake customer, when the SE has Snowhouse access. Only metadata and query shapes come from Snowhouse; every row in the demo is synthetic.

- **Requirements:** a named `snowhouse` connection in the SE's `connections.toml`, the `snow` CLI installed, and `Runtime: local`. Snowhouse is read-only for this path: it only serves mining (`snow sql -c snowhouse`). Every object is built on the demo connection (the scratch build's role and warehouse), never on Snowhouse. When `Runtime: snowflake`, or when either requirement is missing, don't offer the path; say why and offer scratch or BYO.
- **Intake inputs:** the Salesforce account name (required) and optional focus terms (table or subject words that narrow the mining, e.g. a business unit). Company = the Salesforce account's company. Data size, history and source systems follow the mined context, not the defaults.
- **Access (preflight check 6, within STOP 1):** if the `snowhouse` connection or its role fails, show the reason and offer: sign in once and retry, or switch to Bring your own data or Build from scratch.
- **Account pick (within STOP 1):** Phase 0S Step 0S.1 resolves the customer's Snowflake accounts and asks which one to mine and which BI tools to include. That question is part of STOP 1, not an extra stop.
- **Then:** Phase 0S (`snowhouse-context/SKILL.md`) → Phase 1 research (light) → Step 1.5 plan from the mined context → the scratch phases (2, 2b, 2c, 3, 4, 5, 6, 7, F) unchanged in order.
- Mined files stay in `{workdir}/snowhouse/` on the local machine and are never uploaded or shown in customer-facing outputs (`snowhouse-context/SKILL.md` § Rules).

## Speed run

`Speed run: on` in the spec means every phase favors speed over data integrity and test coverage. Default off. Each phase reads the flag from the spec and applies only the lines that concern it:

- **Intake:** speed-run form only (§ Step 0), no details form. Data size `small`.
- **Phase 0S (Snowhouse):** 14-day window, top 50 patterns, at most 8 tables; skip journey and session analysis.
- **Phase 1 research:** minimal: at most one web search, a short brief (industry, 3 personas, brand colors, source systems). Skip it if web search is unavailable.
- **SQL:** run inline with `sql_execute`. Use file-first (`shared/execution-rules.md` § 1) only for one statement over ~50 KB. Still append every executed statement to the SQL log, so setup and teardown SQL exist.
- **Row counts:** one `UNION ALL` count query after the dims and one after the facts, not one per INSERT. Still stop on a 0-row table.
- **Data tests:** skip 2.4 RAW tests, 3.3 GOLD tests and pre-VQR testing (`shared/data-testing.md` § 6.3).
- **Governance:** apply tags and policies, skip the access-matrix tests; run the demo proof query once.
- **Compile first:** still compile every statement (`only_compile=true`) before running it (`shared/execution-rules.md` § 8).
- **Verification gates:** one object-existence check per phase. A failed statement gets one fix attempt (changed SQL; § 9); no redo-and-re-verify loop. Stop only when a later phase cannot run.
- **Plan (Step 1.5):** draft it and write it to the spec, but don't stop for approval; show it only in the final summary.
- **Phase 5:** 8-10 plan questions as VQRs, no per-VQR pre-tests, one `call_cortex_analyst` smoke test.
- **Artifacts:** no uploads to `@<DB>.PUBLIC.ARTIFACTS` on `local`; on `snowflake` upload only the spec and the setup and teardown SQL. Create the stage only when something needs it.
- **App track:** always used (see Phase Order). The ladder stops at rung 3 plus one chat answer.
- **Phase F storyline:** short form (see `shared/demo-storyline.md` § Speed run).
- **Final summary:** say plainly that this was a speed run and which tests and checks were skipped.

## Step 1.5: Plan approval (STOP 2 of 2)

After research (scratch), introspection (BYO) or Phase 0S (Snowhouse), and before any data or object is built, present one plan screen and stop with one `ask_user_question` call (Approve / Adjust):

- **GOLD tables:** each table with its key columns (scratch: to be generated; BYO: existing; Snowhouse: the mined tables with the customer's real table and column names, to be generated with synthetic rows)
- **Semantic view:** `<CUSTOMER>_ANALYTICS_SV` with its metrics and dimensions (Snowhouse: metric names are the BI tool aliases from the mined patterns)
- **Sample questions:** 8-20, built from the must-answer questions and story signals (Snowhouse: from the top mined patterns, `## Snowhouse context` → Top questions); they become the VQRs
- **Agents:** `<COMPANY>_AGENT` and, if ticked, `<COMPANY>_<ROLE>_AGENT`, each with persona and 4 sample questions (Snowhouse: include the mined agent workflows)
- **App pages:** tabs and what each shows (React app ON only; Snowhouse: from the mined usage shape, named after the customer's report families)

Apply any adjustments, then write the approved plan to `## Plan` in the spec. The plan fixes the semantic view and agent names. Everything after runs unattended: Phase 2 generates data that answers the plan's questions, Phase 5 builds the semantic view and agents from the plan, and the app track uses the plan's names. If what gets built doesn't match the plan or fails to compile, fix it yourself under the normal retry rules (`shared/verification.md`, `shared/execution-rules.md` § 9) and record each deviation in that phase's outputs; don't ask the user.

Speed run: draft the plan and write it to `## Plan` without stopping.

## Phase Order

Every phase runs sequentially in the main session, except the app track below.

**App track (React app ON, every run):** when GOLD is loaded (end of Phase 3 on scratch, end of Phase 0 on BYO), launch `build-demo-app/SKILL.md` Steps 7.1-7.4 as a background subagent (`task`, `run_in_background: true`): scaffold, brand, tabs, routes, `npm install` and `tsc`. Brief it with the spec path, the GOLD tables, the app query role, and the semantic view and agent names and app pages from `## Plan`. The subagent does not inherit this skill, so the brief must say: follow `build-demo-app/SKILL.md`, write logs under `{workdir}/logs/`, **stop after Step 7.4 (do not deploy)**, write only `### Phase 7`, never touch other phases' objects. The main thread continues 2b/2c/tests/4/5, then builds Phase 6. The deploy waits for Phase 6 so the app ships with its Architecture tab: after Phase 6, copy `{workdir}/demo-architecture.html` to `{workdir}/app/public/architecture.html` (Architecture diagrams ON only), then run Step 7.5 (build and deploy) and Step 7.6 (verification ladder) in the main thread. The names are fixed by the plan, so there is no patch step. If the subagent failed, run Steps 7.1-7.4 inline first.

```
Step 0 Intake ─► write spec                                  STOP 1 of 2
  ├─► [BYO] 0 introspection ─► 1.5 plan ─► [2b RBAC] ─► [2c GOVERNANCE] ─► 5
  ├─► [Snowhouse] 0S snowhouse-context (snow sql -c snowhouse, metadata only) ─► then the scratch flow below
  └─► 1 research (fills spec: branding, personas, source systems; light on Snowhouse)
        └─► 1.5 plan approval: tables, SV, questions, agents, pages   STOP 2 of 2
        └─► 2 generate-data (answers the plan's questions)
              default:    GOLD dims ─► GOLD facts               (no RAW/SILVER)
              pipeline:   RAW dims ─► RAW facts ─► 2.4 RAW tests (no GOLD objects)
                └─► [2b RBAC if ticked: access roles + functional roles, future grants]
                └─► 3 transform-govern (always on scratch)
                      default:    [2c GOVERNANCE if ticked] ─► 3.3 GOLD tests
                      pipeline:   3.1 SILVER DTs ─► 3.2 GOLD DTs ─► [2c GOVERNANCE if ticked] ─► 3.3 GOLD tests
                        └─► [4 ML if ticked]
                              └─► 5 AI layer from the plan: search docs ─► SV ─► search svc ─► agents
                                    └─► 6 architecture diagram (introspects all objects; app 7.1-7.4 already built in background)
                                          └─► 7 app: copy diagram to app/public/ ─► 7.5 deploy ─► 7.6 ladder
                                                └─► final assembly ─► F demo storyline ─► final summary
```

Skip rules: Company research OFF → skip 1. Standard RBAC OFF → skip 2b (AI-layer grants then go to ACCOUNTADMIN only). Governance OFF → skip 2c. Governance requires RBAC: selecting Governance at intake auto-selects Standard RBAC. ML OFF → skip 4. Cortex Search OFF → skip search docs and search service in Phase 5. Architecture OFF → skip 6. React app OFF → skip 7. Full data pipeline OFF → no RAW/SILVER, skip 2.4, 3.1, 3.2; GOLD generated directly. Phase 3 is never skipped on scratch or Snowhouse. Snowhouse follows every scratch skip rule; Phase 0S runs only on the Snowhouse path.

## Stopping Points

Two stops, no more:
- ✋ Step 0: intake (one or two `ask_user_question` calls)
- ✋ Step 1.5: plan approval (skipped on speed run)

Everything else shows results inline and continues. Stop early only if a verification gate fails after retry and can't be fixed without the user, or a phase's Requires are missing.

**Never end a turn mid-run.** Never say "I'll let you know when it finishes." Every phase runs to completion before the next begins.

## Final Assembly and Review

Assemble `{customer}_demo_setup.sql` and `{customer}_demo_teardown.sql` from `{workdir}/{customer}_sql_log.sql` using `shared/sql-runbook.md`. On BYO the teardown never drops the user's databases. For scratch builds with `Runtime: snowflake`, add `DROP STAGE IF EXISTS <DB>.PUBLIC.ARTIFACTS;` to the teardown. For BYO, add it only if demo-builder created the stage (check the spec).

**Run the final verification gate:** check all expected files exist, all expected objects exist, no unfilled placeholders in the app.

**Phase F: Demo storyline (finalizer, always):** run `shared/demo-storyline.md`. It writes `{workdir}/{customer}_demo_storyline.md` for the SE: what the synthetic data shows in the customer's business terms (each term glossed for a non-expert), the 3-4 insights worth highlighting, with numbers from queries run now, a recommended demo flow, and the app clickthrough when React app is ON. A failure here never blocks the final summary. Note it and continue.

**If `Runtime: snowflake`:** upload every artifact to the stage:
```sql
PUT file://{workdir}/{customer}_demo_spec.md @<DB>.PUBLIC.ARTIFACTS/spec/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_sql_log.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_demo_setup.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_demo_teardown.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_test_queries.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/research-{customer}.md @<DB>.PUBLIC.ARTIFACTS/research/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/demo-architecture.html @<DB>.PUBLIC.ARTIFACTS/architecture/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/{customer}_demo_storyline.md @<DB>.PUBLIC.ARTIFACTS/storyline/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
PUT file://{workdir}/app.zip @<DB>.PUBLIC.ARTIFACTS/app/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;
```

Then run `LIST @<DB>.PUBLIC.ARTIFACTS;` and include the stage paths in the final summary.

**Snowhouse path:** never upload `{workdir}/snowhouse/` (mined patterns and the harvested context) on any runtime, and run the Snowhouse privacy check (`shared/verification.md` § 7b) before the final summary.

Present in one message. **First line:** the app URL with the warm-up note ("allow about 5 minutes after deploy for the URL to respond"), or, if Phase 7 ran in local mode, `App: local mode` with `http://localhost:3000` and its limits (local only, not shareable, stops when the terminal closes, not hosted in Snowflake).

**Then the storyline:** the one-line story and the demo flow steps from `{customer}_demo_storyline.md`, inline (see `shared/demo-storyline.md` § Final summary hook).

**Agent links** (used in the Links block): get `<org>` and `<account>` from `SELECT LOWER(CURRENT_ORGANIZATION_NAME()), LOWER(CURRENT_ACCOUNT_NAME());` and list each agent with:
- Snowsight Agents: `https://app.snowflake.com/<org>/<account>/#/agents`, then select `<AGENT_NAME>` (AI & ML > Agents)
- Snowflake CoWork (opens that agent): `https://ai.snowflake.com/<org>/<account>/#/ai/chat/new?db=<DB>&schema=<SCHEMA>&agent=<AGENT_NAME>`

Both are confirmed. Snowsight has no confirmed per-agent URL, so give the list page and "select `<AGENT_NAME>`"; never invent one. On a private-connectivity account, CoWork is at `https://si-<org>-<account>.privatelink.snowflakecomputing.com` instead.

Then: the chatbot check, the stage listing (if hosted), and any failed or defaulted phases. Then show built vs plan: tables, metrics, VQRs, agents and pages, with each deviation and why. On speed run, show the drafted plan here. Offer adjustments (for example: add questions, rename an agent, change a page).

**End with one `Links` block**, the last thing in the message, listing together:
- **App:** the app URL with the warm-up note, or `App: local mode` with `http://localhost:3000` (omit if React app was off)
- **Agents:** for each agent, its Snowsight and Snowflake CoWork links as above
- **Files:** demo storyline, spec, setup SQL, teardown SQL, architecture diagram, research brief, test queries, as clickable absolute `file://` paths on `local`, or `@<DB>.PUBLIC.ARTIFACTS/...` stage paths on `snowflake`. Skip any file that wasn't produced.

## Output

Scratch produces every item selected at intake; BYO produces 5-13.
1. Database with GOLD and ANALYTICS (+ RAW, SILVER, ML when ticked)
2. Synthetic data, 2-3 years, PK/FK declared: in GOLD by default, in RAW only with pipeline
3. SILVER Dynamic Tables (cleaning: dedup, NULL handling, casts, derived columns) and GOLD Dynamic Tables, only with pipeline
4. Tag-based governance (if selected): tags, masking policies, row access policy, demo proof query (owner vs ANALYST vs ENGINEER)
5. Standard RBAC (if selected): `<SCHEMA>_R/_RW/_DDL` database roles and `{DB}_ANALYST` (`_R`) and `{DB}_ENGINEER` (`_RW`) functional roles, each granted only to SYSADMIN; `_DDL` to the owner role
6. Semantic view with a VQR for every plan question
7. Cortex Search service (if selected)
8. General agent + role-scoped agent (if selected)
9. Architecture diagram HTML showing all demo objects (if selected)
10. Branded React app on Snowflake App Runtime, an APPLICATION SERVICE on Snowpark Container Services (if selected), built last; last-resort local mode (`npm run dev` on localhost) only when the snow connection can't be fixed
11. `{customer}_demo_setup.sql`
12. `{customer}_demo_teardown.sql`
13. `{customer}_demo_storyline.md`: the SE's story, demo flow and app clickthrough

The demo spec at `{workdir}/{customer}_demo_spec.md` records everything and lets any phase be re-run alone.

## Teardown

When the user asks to tear down, clean up or delete a demo, skip intake and run `teardown-demo/SKILL.md`. It reads the spec and `{customer}_demo_teardown.sql`, inventories what still exists, shows the drop list and asks for explicit confirmation (its only stop), drops in dependency order, verifies and reports leftovers. It never drops objects the demo did not create, and on BYO never the user's databases. The final summary of every build names this: "To remove everything later, say *tear down the {customer} demo*."
