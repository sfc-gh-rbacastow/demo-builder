# demo-builder

A Cortex Code skill that builds end-to-end Snowflake demo environments for SE customer engagements: synthetic data, governance, a semantic view, Cortex Search, Cortex Agents, a branded React app, and architecture diagrams.

## Paths

Pick one at intake.

| Path | Use when | Requires |
|---|---|---|
| **Build from scratch** | Start from a company name. Research, synthetic data in `GOLD`, optional RAW → SILVER → GOLD pipeline. | A role that can create databases and warehouses |
| **Bring your own data** | Build the AI layer and app on an existing customer database. | The database name and the grants the skill checks in preflight |
| **Existing customer (Snowhouse)** | Mirror a customer's real table and metric names, mined from their query patterns, over synthetic rows. | A named `snowhouse` connection in `connections.toml`, the `snow` CLI installed, and `Runtime: local`. Snowhouse is read-only and serves mining only; objects are built on the demo connection. Snowflake employees only. |

## Runtimes

- **local**: runs on your machine with a local workdir and the `snow` CLI. Required for the Snowhouse path.
- **snowflake**: runs in a hosted environment with no persistent local filesystem. Artifacts are saved to `@<DB>.PUBLIC.ARTIFACTS`.

The runtime is detected from the platform (`darwin`/`win32` → local, `linux` → snowflake) and recorded in the demo spec.

## Phases

The main skill (`SKILL.md`) gathers intake, writes a demo spec, and runs the phases in order. Each phase is a child skill:

| Skill | Phase |
|---|---|
| `research-company` | Company research (scratch) |
| `snowhouse-context` | Mine query patterns, BI tools and schemas from Snowhouse (Snowhouse path) |
| `generate-data` | Create the database and synthetic data |
| `transform-govern` | Optional pipeline and GOLD tests |
| `build-rbac` | Standard RBAC (access roles, functional roles) |
| `build-governance` | Tags, masking, row access |
| `build-ai-layer` | Semantic view, Cortex Search, Cortex Agents |
| `build-ml` | Optional ML pipeline |
| `build-architecture` | Architecture diagrams |
| `build-demo-app` | React app on Snowflake App Runtime |
| `teardown-demo` | Inventory and drop everything the demo created |

Two decisions are made by asking, never by inference: the intake form at the start, and the plan approval before anything is built.

## Layout

```
SKILL.md              main skill: intake, paths, plan, phase order
shared/               spec format, conventions, preflight, SQL runbook, execution rules
<phase>/SKILL.md      one child skill per phase
skill_evidence.yaml   evidence the skill catalog checks
```

## Install

Symlink the repo into Cortex Code's skill folder:

```bash
ln -s ~/Desktop/Projects/personal_git/demo-builder ~/.snowflake/cortex/skills/demo-builder
```

Then ask Cortex Code to build a demo, for example "build a demo for Acme Corp", "demo on my database", or "demo from Acme's query patterns".

## Teardown

Ask for teardown by name ("tear down the Acme demo"). The skill lists every object it created, grouped by type, and drops only after you confirm.

## Contributing

Work on a branch and open a PR into `main`. Keep phase skills self-contained, and update `shared/` when a convention changes for every phase.
