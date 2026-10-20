# PLAN: demo-builder modular phase split (PR #4, branch speedup-v2)

Temporary planning file from Architect. Coder deletes it in the final commit before the PR is ready.
Part 1 is the original edit list. Part 2 is the addendum with Ryan's answers; **Part 2 overrides Part 1 wherever they conflict.**

Ryan approved the structure. Move and split content only. Keep round 2 order (architecture = Phase 6, app = Phase 7, last)
and every speedup-v1 behavior: single intake, GOLD-direct default, transforms opt-in, 3 stops, background work.
Use `git mv` so history follows the files.

---

## Part 1: Edit list

### Target tree (under demo-builder/)
- `SKILL.md`: thin orchestrator
- `shared/demo-spec.md`, `shared/conventions.md`, `shared/sql-runbook.md`, `shared/byo-introspection.md`, `shared/data-testing.md` (see A2)
- `research-company/SKILL.md` (Phase 1)
- `generate-data/SKILL.md` + `references/data-generation.md` (Phase 2)
- `transform-govern/SKILL.md` + `references/governance-patterns.md` (Phase 3, always runs on scratch; see A1)
- `build-ml/SKILL.md` + `references/ml-patterns.md` (Phase 4, optional)
- `build-ai-layer/SKILL.md` + `references/ai-layer.md` (Phase 5)
- `build-architecture/SKILL.md` + `references/architecture-html.md` (Phase 6)
- `build-demo-app/SKILL.md` + `references/react-app-patterns.md` + `assets/app-template/` (Phase 7, last)
- `skill_evidence.yaml`: leave in place; update any paths it references.

### Edits
1. **shared/demo-spec.md:** create it. It defines the markdown file that intake writes to `{workdir}/{customer}_demo_spec.md`.
   - Sections:
     - `## Intake`: company, path (scratch/BYO), use case/focus, data_size, component checkboxes as ticked, test tier.
     - `## Environment`: database, schemas, warehouse, analyst role, workdir.
     - `## Branding`: colors, logo, tone.
     - `## Personas & questions`
     - `## Phase outputs`: one `### Phase N: <name>` subsection per phase, each with a Status line (done / skipped / failed), objects created (FQNs), file paths and notes.
   - Rules: each phase appends or replaces only its own subsection. No phase relies on conversation memory. Everything a later phase needs must be written in the spec.
2. **shared/conventions.md:** create it and move in:
   - naming: `GOLD.DIM_` / `FACT_` / `AGG_`, and `RAW.<SOURCE>_<TABLE>` if transforms
   - the schema set
   - `{CUSTOMER}_WH` MEDIUM and the `{CUSTOMER}_ANALYST` role
   - the GOLD-direct default and always-on financial masking
   - the test tiers (full default, core opt-down)
   - "log every SQL statement"
3. **shared/sql-runbook.md:** `git mv references/sql-runbook.md shared/sql-runbook.md`. Add that each phase appends its SQL to `{workdir}/{customer}_sql_log.sql` under a `-- Phase N` header, and the orchestrator assembles setup/teardown from that file at the end.
4. **shared/byo-introspection.md:** create it and move the parent's Step 0.2 here unchanged (BYO introspection, classification, persona confirmation). The one change: it writes its findings to the demo spec, in `## Environment`, `## Personas & questions` and a `### Phase 0: BYO introspection` outputs entry.
5. **SKILL.md:** rewrite it as a thin orchestrator, about 120 lines or fewer. Remove all phase detail. Contents:
   - When to Use
   - Component map (phase → child skill)
   - Step 0 intake form: write the demo spec (STOP 1 of 3); for BYO, run `shared/byo-introspection.md`
   - The Execution Model (MANDATORY), unchanged, except subagent briefs now pass the demo spec path
   - Phase order and dependency graph, both branches
   - Skip rules per checkbox
   - The 3 stops: intake / combined SV + agents (inside build-ai-layer) / final review
   - Final assembly: the runbook from the SQL log, plus the output list

   Orchestration rule: before starting each phase, check that its Requires are present in the spec. If any is missing, stop and report.
6. **research-company/SKILL.md:**
   - Absorb parent Phase 1, Steps 1.1-1.3: docs scan only if a folder is open, analyze, domain focus, echo.
   - Keep the current research brief workflow and non-interactive mode.
   - Write the brief path and use-case summary into its Phase outputs subsection.
7. **generate-data/SKILL.md (new):**
   - Move parent Phase 2, Steps 2.1-2.4, here verbatim.
   - `git mv` data-generation.md into `generate-data/references/`. data-testing.md goes to `shared/` instead (see A2).
   - Step 2.4 RAW tests stay gated on transforms.
   - Outputs: schemas and tables created, row counts, a test results summary.
8. **transform-govern/SKILL.md (new):**
   - Move parent Phase 3, Steps 3.1-3.4, here.
   - `git mv` governance-patterns.md into `transform-govern/references/`.
   - Header: "Always runs (scratch path); Steps 3.1-3.2 only if RAW→GOLD transforms". The phase is not optional as a whole: financial masking (3.3) and the GOLD tests (3.4) run on every scratch build. The orchestrator must not label Phase 3 optional.
   - Link `../shared/data-testing.md`.
   - Move the "Dynamic Table refresh stuck" troubleshooting here.
9. **build-ml/SKILL.md (new):** move parent Phase 4 here, and `git mv` ml-patterns.md into `build-ml/references/`. Gated on the ML checkbox.
10. **build-ai-layer/SKILL.md:**
    - `git mv` `references/ai-layer.md` into `build-ai-layer/references/` and fix the links.
    - Replace "pass it the session context" with "read the demo spec".
    - The combined SV + agents stop (2 of 3) stays here.
11. **build-architecture/SKILL.md (new, Phase 6):**
    - Split the architecture-diagram part out of build-demo-app, and `git mv` architecture-html.md into `build-architecture/references/`.
    - It may run as a background subagent: it reads the spec (and the research brief if present) and writes its HTML paths to its outputs.
    - Future-state layers follow the transforms checkbox.
12. **build-demo-app/SKILL.md (Phase 7, last):**
    - Keep only the app steps.
    - `git mv` react-app-patterns.md into `build-demo-app/references/`, and keep `assets/app-template/` under `build-demo-app/assets/`.
    - The scaffold may already have been done in the background, so check the outputs section first (see A4).
    - The deploy verification folds into the final review.
13. **Every phase SKILL.md** starts, right after the frontmatter, with:
    - `Requires:` the spec sections and prior-phase outputs it reads
    - `Produces:` the objects and files it creates, plus the spec section it writes
    - `Standalone:` how to run it alone ("point me at a demo spec .md")

    Each child's frontmatter `description` says it can run standalone given a demo spec path. Requires/Produces per phase (A1 overrides this for generate-data and transform-govern; A4 for build-demo-app):

    | Phase | Requires | Produces |
    |---|---|---|
    | research-company | Intake | brief .md, use case |
    | generate-data | see A1 | see A1 |
    | transform-govern | see A1 | see A1 |
    | build-ml | Phase 3 GOLD | ML tables, model |
    | build-ai-layer | Phase 3 outputs, or BYO Phase 0 | SV, search service, agents |
    | build-architecture | Intake, plus the research brief if present | HTML files |
    | build-demo-app | see A4 | see A4 |
14. **Cleanup:**
    - Delete the now-empty root `references/` folder.
    - Grep the repo for old paths and fix them: `references/`, and the `Step 2.` / `Step 3.` cross-links.
    - Phase numbers stay as they are.

### Verify
- The parent SKILL.md has no phase detail.
- Each child is readable alone and has Requires / Produces / Standalone.
- Every reference is reachable by a relative path.
- `git diff -M --stat` shows the moves as renames.
- Dry run: give build-ai-layer only a hand-written demo spec, and confirm it needs nothing from chat.
- Re-run caterpillar_demo_1 with defaults: behavior is unchanged (same 3 stops, background lanes still launch).

---

## Part 2: Addendum (Ryan's answers; overrides Part 1)

### A1. GOLD branch logic: explicit and mutually exclusive
The orchestrator, generate-data and transform-govern each state the same rule:

- **Default (GOLD-direct, transforms OFF):** generate-data creates and loads the GOLD tables directly. transform-govern skips 3.1-3.2 and runs masking + GOLD tests.
- **Transforms ON (RAW→[SILVER]→GOLD):** generate-data creates ONLY RAW, plus the SILVER schema if ticked. It must NOT create, pre-create or load any GOLD table. transform-govern builds GOLD exclusively via Dynamic Tables (3.1 SILVER if ticked, 3.2 GOLD DTs), then runs masking + GOLD tests.
- **Both paths:** masking (financial always, PII if ticked or detected) and the GOLD tests apply to GOLD. With transforms ON, masking also covers RAW and SILVER. Apply the policies after the DTs are final.

Guards:
- **generate-data, top of file:** add the rule "If transforms = ON, never create objects in the GOLD schema." Add a matching outputs check: "GOLD tables created: 0" when transforms is ON.
- **transform-govern:** if transforms is ON and GOLD tables already exist that were not built as DTs, stop and report.

Requires/Produces (replaces item 13 for these two phases):

**generate-data**
- Requires: Intake (transforms flag, data_size, focus), Environment.
- Produces, transforms OFF: the GOLD schema with `GOLD.DIM_` / `FACT_` tables loaded, and test results on GOLD.
- Produces, transforms ON: RAW (plus the SILVER schema if ticked) with `RAW.<SOURCE>_` tables loaded, and RAW test results. No GOLD objects.

**transform-govern** (always runs on scratch)
- Requires: Phase 2 outputs; with transforms ON, also requires that the RAW tests passed.
- Produces, transforms ON: SILVER DTs (if ticked) and GOLD DTs, with `scheduling_state` ACTIVE.
- Produces, both paths: the analyst role, masking policies, and GOLD test results.

Orchestrator graph and skip rules: show the two branches as alternatives, never both. Label Phase 3 "always runs; 3.1-3.2 only if transforms".

### A2. data-testing.md goes to shared/
Use `shared/data-testing.md`, not `generate-data/references/`. Phase 2 (RAW tests) and Phase 3 (GOLD tests) both use it, and both phases must run standalone, so neither should reach into the other's folder. Both link `../shared/data-testing.md`.
**Coder: the move currently staged on speedup-v2 is `references/data-testing.md -> generate-data/references/data-testing.md`. Re-target it to `shared/data-testing.md`.**

### A3. Collect everything possible at intake (expands items 1 and 5)
Rule: later phases must not stop to ask for anything intake could have collected. Each phase reads the spec. If a value is missing, it uses the default in `shared/conventions.md` and records "defaulted" in its outputs; it does not ask. The only other stops are 2 (combined SV + agents approval) and 3 (final review).

Add these to the intake. Every field has a default, so "defaults" still means company name only.

| Group | Fields and defaults |
|---|---|
| Environment | database name (`<CUSTOMER>_DEMO`), warehouse size (MEDIUM), workdir (`./<customer>_demo`) |
| Data | data_size, history length (default 3 yrs), domain/focus division, key source systems (default: from research) |
| Personas & questions | demo audience/roles (default from research: Analyst + Executive), role-scoped agent persona (default: first non-analyst persona), 3-5 must-answer questions (optional; default: derived in Phase 5) |
| Search | unstructured doc types (default: 2-3 inferred from the domain, e.g. policies, reports) |
| App and Branding (new `## App` + `## Branding` spec sections) | app name/title (default "<Company> Demo"), template (default `build-demo-app/assets/app-template`; record any alternative), tabs (default: Chat + Dashboard + the template defaults), brand colors (default: from research/website; fallback #29B5E8), logo source (URL or file path; default: from research), tone/tagline (optional) |
| Architecture | current-state source systems (default: from research), include future state (yes) |
| BYO | database names (already asked), plus the same App / Branding / Personas fields |

How to ask:
- Ask in at most two `ask_user_question` calls inside STOP 1: (a) the checkbox form as now; (b) an optional details form with every field pre-filled with its default. Skip (b) when the user says "defaults".
- If research is still running when intake closes, branding fields marked "from research" stay "pending-research" in the spec. The background app scaffold/branding agent fills them in when the brief lands, or falls back to the defaults.

### A4. Background app work starts at intake (refines items 11-12 and the Execution Model)
- **Intake-time background batch:** launch app scaffold + branding from the template, using the spec's App and Branding sections. The agent writes `### Phase 7a: App scaffold (background)` outputs. No API routes, no agent wiring, no deploy.
- **build-demo-app (Phase 7, still last):**
  - Requires: Phase 5 agents, plus the Phase 7a outputs. If 7a is missing or failed, it scaffolds itself.
  - Produces: API routes wired to the agents, the build, the deploy, and the app URL.
- **build-architecture (Phase 6):** also launches in the intake-time background batch. That is unchanged.

### Additional verification
- Transforms ON run: zero non-DT GOLD tables, and GOLD is built only by DTs.
- Transforms OFF run: no RAW or SILVER schemas created.
- Neither run prompts the user outside stops 1-3. Grep every child SKILL.md for `ask_user_question`: only the orchestrator (intake) and build-ai-layer (stop 2) may contain it.
