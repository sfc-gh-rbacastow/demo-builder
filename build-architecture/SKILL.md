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

**Load** `references/architecture-html.md` for the layout spec, introspection queries, HTML rules, and object display conventions.

## Workflow

### Step 6.1: Introspect the database

Run the SHOW commands from `references/architecture-html.md` § Introspection queries against the demo database. Collect:
- Every schema that exists
- Every object in each schema (tables, Dynamic Tables, views, semantic views, search services, agents, stages, tags, policies, database roles)
- Account-level objects: warehouse, functional roles (`SHOW ROLES LIKE '<DB>_%'`), the app service (`SHOW APPLICATION SERVICES`: name, compute_pool, url) if Phase 7 ran hosted

### Step 6.2: Generate the HTML

Build a single self-contained `{workdir}/demo-architecture.html` following `references/architecture-html.md`:
- Database as the centre box with schema cards inside
- Account-level objects (warehouse, the two functional roles each granted to SYSADMIN, the app as "Snowflake App Runtime - Application Service, serverless (Snowpark Container Services)" — or, when it fell back, without "serverless" plus the compute pool — with service name, URL and query role `<DB>_ANALYST`, or "Local dev server (not deployed)" in local mode) outside the database box; the database role hierarchy (`_R → _RW → _DDL`) inside each schema
- Relationship lines for DT flow, SV→GOLD, agent→SV, agent→search, app→agent, policies→schemas, role hierarchy
- Only schemas and objects that actually exist appear
- Group long lists (e.g. "GOLD: 12 tables" with names listed small)
- Inline CSS, system fonts, no external requests, no JS
- Brand colors from the spec as accents only (schema headers, role badges)

### Step 6.3: Verify

Run `../shared/verification.md` § 1 (file exists, non-empty, contains `<html` or `<!DOCTYPE`). Additionally:
- Every schema returned by `SHOW SCHEMAS` appears as a box in the HTML
- Every object type that has objects appears in the correct schema box (grep the HTML for key names)

## Outputs (write to `### Phase 6: Architecture diagram`)

- Status: done / skipped / failed
- Files: `{workdir}/demo-architecture.html`
- Notes: schemas and object counts discovered
