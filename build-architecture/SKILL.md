---
name: build-architecture
description: "Child of demo-builder (Phase 6). Generate current-state and future-state architecture HTML diagrams for a customer demo, branded, with the future-state layers matching what was built. Runs standalone given a demo spec .md path, and as a background subagent from intake. Triggers: demo architecture diagram, current state architecture, future state architecture, demo architecture html."
parent_skill: demo-builder
---

Requires: spec `## Intake`, `## Branding`, `## Architecture`; the research brief (`### Phase 1` Files) if present. Later phase outputs are optional: when present, the future state names the objects actually built.
Produces: `{workdir}/current-state-architecture.html`, `{workdir}/future-state-architecture.html`. Writes `### Phase 6: Architecture diagrams`.
Standalone: point me at a demo spec .md.

# Build Architecture (demo-builder Phase 6)

Runs before the app (Phase 7). When `demo-builder` starts it in the background at intake, poll for the research brief up to 10 minutes, then proceed with the spec alone. It never asks the user anything.

**Load** `references/architecture-html.md`.

## Workflow

Create two self-contained HTML files:
1. `current-state-architecture.html` — current fragmented landscape with pain points
2. `future-state-architecture.html` — Snowflake-powered future state showing what was built

Use brand colors, accurate source system names, and only what you know. Include stats bars and AI use-case cards in the future state.

**Future-state layers follow the transforms checkbox:** GOLD (+ ANALYTICS) on the default path; RAW → (SILVER) → GOLD via Dynamic Tables only when RAW→GOLD transforms is ticked.

If both files already exist, regenerate only what is missing.

## Outputs (write to `### Phase 6: Architecture diagrams`)

- Status: done / skipped / failed
- Files: both HTML paths
