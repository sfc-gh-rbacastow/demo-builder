# Demo Spec Format

Every demo-builder run keeps its state in one markdown file: `{workdir}/{customer}_demo_spec.md`. Intake (Step 0) writes it. Each phase reads it and writes only its own `### Phase N` subsection under `## Phase outputs`.

Rules:
- No phase relies on conversation memory. Everything a later phase needs is written here.
- A phase appends or replaces only its own subsection.
- Every phase reads `Speed run`. When it is `on`, apply `SKILL.md` § Speed run.
- A value that is missing is taken from `conventions.md` and noted as "defaulted" in that phase's outputs. Phases never stop to ask for it.
- `pending-research` marks a value that waits for the research brief. Whoever reads it after the brief lands fills it in; otherwise use the default.

## Template

```markdown
# Demo Spec: {Company}

## Intake
- Speed run: off | on
- Company: {Company}
- Path: scratch | byo | snowhouse
- Source databases (BYO): {DB1, DB2} | n/a
- Salesforce account (Snowhouse): {name} | n/a
- Focus terms (Snowhouse): {terms} | none
- Focus / use case: {division or narrative}
- Data size: small | medium | large | {rows}
- History: {3} years
- Key source systems: {list} | from research
- Build components (ticked):
  - [x] Company research
  - [ ] Cortex Search
  - [x] Role-scoped agent (1)
  - [x] Architecture diagrams
  - [x] React app
- Data & governance (ticked):
  - [x] Standard RBAC
  - [x] Governance (tags, masking, row access)
  - [ ] Full data pipeline (RAW → SILVER → GOLD via Dynamic Tables)
  - [ ] ML pipeline
  - [x] Full data-test suite
- Search doc types: {policies, reports, ...}

## Environment
- Database: {CUSTOMER}_DEMO
- Schemas: GOLD, ANALYTICS[, RAW, SILVER][, ML]
- Warehouse: {CUSTOMER}_WH (MEDIUM)
- Access roles (if Standard RBAC): {DB}.<SCHEMA>_R / _RW / _DDL per data schema
- Functional roles (if Standard RBAC): {DB}_ANALYST (_R), {DB}_ENGINEER (_RW), each → SYSADMIN only (never granted to each other)
- Owner role: {OWNER_ROLE} (role running the build; holds _DDL, owns objects, applies tags/policies)
- Governance schema (if Governance): {DB}.GOVERNANCE
- Connection: {connection name}
- Owner role: {OWNER_ROLE} (CURRENT_ROLE() at build start; owns objects, holds _DDL)
- Workdir: {path}
- SQL log: {workdir}/{customer}_sql_log.sql
- Runtime: local | snowflake
- Artifact stage: @{CUSTOMER}_DEMO.PUBLIC.ARTIFACTS
- Preflight:
  - snow CLI (React app ON only): pass | fail | skipped — authenticator {authenticator}
  - Role: {ROLE} (sufficient | insufficient)
  - Node: v{X} | unavailable
  - Browser: available | unavailable
  - Web search: available | unavailable
  - Snowhouse (Snowhouse path only): pass | fail | skipped

## Branding
- Colors: {#hex, #hex} | pending-research
- Logo: {URL or file path} | pending-research
- Tone / tagline: {text} | none

## App
- Mode: hosted (Snowflake App Runtime — APPLICATION SERVICE on SPCS) | local mode (Next.js dev server on http://localhost:3000; not deployed)
- Service: {CUSTOMER}_APP (hosted) | n/a (local)
- Compute: serverless (default) | managed compute pool (fallback: {reason}) | n/a (local). Write-once: changing it means drop and recreate the service.
- URL: {app URL, responds ~5 min after deploy} | http://localhost:3000 (local)
- Query role: {DB}_ANALYST
- Title: {Company} Demo
- Template: build-demo-app/assets/app-template.md (unpack with unpack_template.py)
- Tabs: Chat, Dashboard[, ...]

## Personas & questions
- Audience: {Analyst, Executive}
- Role-scoped agent persona: {persona}
- Must-answer questions:
  1. {question} | derived in Phase 5

## Plan
Approved at Step 1.5 (speed run: drafted, not approved). Fixes the semantic view and agent names.
- GOLD tables: {TABLE: key columns; ...}
- Semantic view: {CUSTOMER}_ANALYTICS_SV — metrics: {list}; dimensions: {list}
- Sample questions (become VQRs, 8-20):
  1. {question}
- Agents: {COMPANY}_AGENT ({persona}, 4 sample questions)[; {COMPANY}_{ROLE}_AGENT ({persona}, 4 sample questions)]
- App pages: {tab: what it shows; ...} | n/a
- Approved: yes | speed run (not shown)

## Story signals
Deliberate patterns baked into the generated data. Each signal has a table/column, a generation mechanism, and an expected test value. Require 3-4 signals; assert each in data tests. These seed VQRs and agent sample questions.

| Signal | Table.Column | Generation mechanism | Expected test result |
|---|---|---|---|
| {e.g. Competitor launch eroding region X} | {FACT.REGION + PRODUCT} | {multiplier or filter} | {Region X share drops from Y% to Z%} |

## Snowhouse context
Snowhouse path only (written by Phase 0S; format in `snowhouse-context/references/context-contract.md`). Summary of the customer's mined query patterns: target account (local only), window, BI tools, kept tables with real names, relationships, metrics, filters, usage shape, top questions, file pointers. No SQL text. `n/a` on scratch and BYO.

## Phase outputs

### Phase 0: BYO introspection
- Status: done | skipped | failed
- Objects: ...
- Files: ...
- Notes: table classification, FK graph, existing semantic views

### Phase 0S: Snowhouse context (Snowhouse path only)

### Phase 1: Research & discovery
### Phase 2: Data generation
### Phase 2b: Standard RBAC
### Phase 2c: Governance
### Phase 3: Transform & govern
### Phase 4: ML
### Phase 5a: Search docs
### Phase 5: AI layer
### Phase 7: Demo app
### Phase 6: Architecture diagram
### Phase F: Demo storyline
### Phase T: Teardown (only after a teardown run)
```

Each `### Phase N` subsection uses the same four lines: `Status`, `Objects` (fully qualified names), `Files` (paths), `Notes`.
