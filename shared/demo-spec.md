# Demo Spec Format

Every demo-builder run keeps its state in one markdown file: `{workdir}/{customer}_demo_spec.md`. Intake (Step 0) writes it. Each phase reads it and writes only its own `### Phase N` subsection under `## Phase outputs`.

Rules:
- No phase relies on conversation memory. Everything a later phase needs is written here.
- A phase appends or replaces only its own subsection.
- A value that is missing is taken from `conventions.md` and noted as "defaulted" in that phase's outputs. Phases never stop to ask for it.
- `pending-research` marks a value that waits for the research brief. Whoever reads it after the brief lands fills it in; otherwise use the default.

## Template

```markdown
# Demo Spec: {Company}

## Intake
- Company: {Company}
- Path: scratch | byo
- Source databases (BYO): {DB1, DB2} | n/a
- Focus / use case: {division or narrative}
- Data size: small | medium | large | {rows}
- History: {3} years
- Key source systems: {list} | from research
- Components (ticked):
  - [x] Company research
  - [x] Cortex Search
  - [x] Role-scoped agent (1)
  - [x] Architecture diagrams
  - [x] React app
  - [ ] ML pipeline
  - [ ] RAW→GOLD transforms
  - [ ] SILVER layer
  - [ ] PII masking
- Test tier: full | core
- Search doc types: {policies, reports, ...}

## Environment
- Database: {CUSTOMER}_DEMO
- Schemas: GOLD, ANALYTICS[, RAW][, SILVER][, ML]
- Warehouse: {CUSTOMER}_WH (MEDIUM)
- Analyst role: {CUSTOMER}_ANALYST
- Connection: {connection name}
- Workdir: {path}
- SQL log: {workdir}/{customer}_sql_log.sql
- Runtime: local | snowflake
- Artifact stage: @{CUSTOMER}_DEMO.PUBLIC.ARTIFACTS | n/a (local)

## Branding
- Colors: {#hex, #hex} | pending-research
- Logo: {URL or file path} | pending-research
- Tone / tagline: {text} | none

## App
- Title: {Company} Demo
- Template: build-demo-app/assets/app-template
- Tabs: Chat, Dashboard[, ...]

## Architecture
- Current-state source systems: {list} | from research
- Include future state: yes

## Personas & questions
- Audience: {Analyst, Executive}
- Role-scoped agent persona: {persona}
- Must-answer questions:
  1. {question} | derived in Phase 5

## Status Tracker

| Phase | Status | Timestamp | Note |
|---|---|---|---|
| 0 Intake | done | {ISO} | |
| 0 Env setup | done | {ISO} | stage created (if snowflake) |
| 1 Research | pending/running/done/failed/skipped | {ISO} | |
| 2 Data generation | pending/running/done/failed/skipped | {ISO} | |
| 3 Transform & govern | pending/running/done/failed/skipped | {ISO} | |
| 4 ML | pending/running/done/failed/skipped | {ISO} | |
| 5a Search docs | pending/running/done/failed/skipped | {ISO} | |
| 5 AI layer | pending/running/done/failed/skipped | {ISO} | |
| 6 Architecture | pending/running/done/failed/skipped | {ISO} | |
| 7a App scaffold | pending/running/done/failed/skipped | {ISO} | |
| 7 Demo app | pending/running/done/failed/skipped | {ISO} | |
| Final assembly | pending/running/done/failed | {ISO} | |

Update this table on every phase transition (start, done, failed). Show it at every user stop and in the final summary.

## Phase outputs

### Phase 0: BYO introspection
- Status: done | skipped | failed
- Objects: ...
- Files: ...
- Notes: table classification, FK graph, existing semantic views

### Phase 1: Research & discovery
### Phase 2: Data generation
### Phase 3: Transform & govern
### Phase 4: ML
### Phase 5a: Search docs (background)
### Phase 5: AI layer
### Phase 6: Architecture diagrams
### Phase 7a: App scaffold (background)
### Phase 7: Demo app
```

Each `### Phase N` subsection uses the same four lines: `Status`, `Objects` (fully qualified names), `Files` (paths), `Notes`.
