---
name: build-architecture
description: "Child of demo-builder (Phase 6). Generate a single demo-architecture.html showing every Snowflake object the demo built, discovered by introspection (SHOW commands). Runs after all objects exist (after Phase 7 or at final assembly). Runs standalone given a demo spec .md path. Triggers: demo architecture diagram, demo architecture html, what did the demo build."
parent_skill: demo-builder
---

Requires: spec `## Intake` (components ticked), `## Environment`; all prior phases that ran must have written their `### Phase N` outputs. Runs after Phase 7 (app deployed) or at final assembly — every object must already exist so the diagram reflects reality.
Produces: `{workdir}/demo-architecture.html`. Writes `### Phase 6: Architecture diagram`.
Standalone: point me at a demo spec .md.

# Build Architecture (demo-builder Phase 6)

Runs after all other phases (including Phase 7 app deploy, if selected) so every object exists. The diagram is built from real objects via SHOW commands, not from the plan.

**Load** `references/architecture-html.md` for the layout spec, introspection queries, HTML rules, and object display conventions, and **start from** `assets/demo-architecture-model.html`: the approved model with every demo-specific value as a `{{TOKEN}}` and a comment block of layout rules. Kirkland sample of the finished look: `~/Desktop/Resources/templates/html/kirkland-demo-architecture-sample.html` (local reference only).

## Workflow

### Step 6.1: Introspect the database

Run the SHOW commands from `references/architecture-html.md` § Introspection queries against the demo database. Collect:
- Every schema that exists
- Every object in each schema (tables, Dynamic Tables with target lag, views, semantic views, search services, agents, pipes, stages, tags, masking/row access/aggregation/projection policies, DMF references, database roles)
- From the spec: `Key source systems` (or `Source databases` in BYO mode) and which `### Phase N` sections ran (for the build bar chips)
- Account-level objects: warehouse, functional roles (`SHOW ROLES LIKE '<DB>_%'`), the app service (`SHOW APPLICATION SERVICES`: name, compute_pool, url) if Phase 7 ran hosted

### Step 6.2: Generate the HTML

Copy `assets/demo-architecture-model.html` to `{workdir}/demo-architecture.html` and fill every `{{TOKEN}}` from introspection, following `references/architecture-html.md`, as a left-to-right flow:
- **Sources** column (spec `Key source systems`, marked simulated for synthetic data; source databases in BYO mode) → **Ingest** card centred between Sources and the panel (how data really landed: generator, Snowpipe, COPY, streaming, or in place)
- **Snowflake** panel with the real logo: Bronze → Silver → Gold cards (RAW / SILVER / GOLD, plain arrows, no labels; only layers that exist), then **Data quality** and **Governance, Horizon** panels with one chip per real policy/tag/role type, then a tooling row of features used
- **Consume, governed** column: agents (CoWork links), CoWork, the app (serverless SPCS or fallback pool, or local mode), role-scoped views, semantic view; all arrows fan from the panel's right-edge midpoint
- Sources and Consume cards spread evenly over the panel height; add or remove whole card blocks and recompute y per the model's comment block
- Footer strap and copyright
- One `viewBox` SVG inside `<div class="sf-arch">` with all CSS scoped under `.sf-arch`, so the same markup can be embedded in the app
- Only objects that actually exist appear; long lists show 4 names then `+ N more`
- Snowflake 2024 palette only, Arial, no external requests, no JS

### Step 6.3: Verify

Run `../shared/verification.md` § 1 (file exists, non-empty, contains `<html` or `<!DOCTYPE`). Additionally:
- Each of RAW / SILVER / GOLD that exists appears as a layer card, and none that don't exist
- Every agent, semantic view, search service and policy name appears in the HTML (grep)
- No hex color outside the palette (grep `#[0-9A-Fa-f]{6}`), no `<script`, no `http` other than the app and CoWork links
- All CSS selectors start with `.sf-arch`
- No `{{` left in the file (every model token filled)

## Outputs (write to `### Phase 6: Architecture diagram`)

- Status: done / skipped / failed
- Files: `{workdir}/demo-architecture.html`
- Notes: schemas and object counts discovered
