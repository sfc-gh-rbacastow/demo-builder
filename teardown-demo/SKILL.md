---
name: teardown-demo
description: "Child of demo-builder (Phase T, on demand). Tear down a demo that demo-builder built: reads the demo spec and the stored {customer}_demo_teardown.sql, inventories what still exists (app service, agents, search services, semantic views, governance policies and tags, functional and database roles, artifact stage, database, warehouse), shows the drop list, requires explicit confirmation before any DROP, runs in dependency order, verifies everything is gone and reports leftovers. Never drops objects the demo did not create; on BYO never drops the user's databases. Triggers: tear down the demo, teardown demo, clean up demo, delete demo, remove demo, drop demo environment, demo cleanup, destroy demo."
parent_skill: demo-builder
---

# Teardown Demo (Phase T)

Requires: a demo spec `{workdir}/{customer}_demo_spec.md` (or its copy on `@<DB>.PUBLIC.ARTIFACTS/spec/`). The teardown runbook `{customer}_demo_teardown.sql` is used when present; if it is missing (the build stopped before final assembly), the drop list is rebuilt from the spec and the SQL log.
Produces: every demo-created object dropped, a verification report, and `### Phase T: Teardown` written to the spec.

Runs only when the user asks. It is never part of a build run and never runs automatically after one.

## Rules

- **Only drop what the demo created.** An object is droppable only if it is named in the spec (`## Environment`, `## App`, `### Phase N` Objects) **or** in a `CREATE` in the setup SQL / SQL log, **and** it still exists. Anything else is out of scope, even if its name looks related.
- **BYO:** never drop the user's databases, schemas, tables or pre-existing roles. Drop only the objects demo-builder created (AI layer, demo schemas, the functional and per-schema database roles, the artifact stage only if the spec says demo-builder created it).
- **App service database:** the app lives in `USER$<USERNAME>.PUBLIC` (the personal database). Drop the APPLICATION SERVICE only, never that database or schema.
- **Warehouse:** drop only if the spec says the demo created it (`<CUSTOMER>_WH` by default). A shared or pre-existing warehouse named at intake is never dropped.
- **Compute pools:** the managed compute pool used by the fallback is Snowflake-managed; never drop it. Drop a compute pool only if the setup SQL created one by name.
- **No DROP before confirmation.** Inventory and SHOW queries are fine; the first destructive statement runs only after the user says yes in this turn.
- Run as the spec's owner role (or ACCOUNTADMIN), with `USE SECONDARY ROLES NONE`.

## Step T.1: Locate the demo

1. Find the spec: a path the user gave, else `{workdir}/*_demo_spec.md`. If several demos match the user's words, ask once which one. On `Runtime: snowflake`, `GET @<DB>.PUBLIC.ARTIFACTS/spec/` and `/sql/` first, because the stage is about to be dropped.
2. Read `Path` (scratch | BYO | snowhouse), `## Environment` (database, schemas, warehouse, owner role, artifact stage), `## App` (mode, service, compute), and each `### Phase N` Objects line. A Snowhouse build is torn down exactly like scratch: it created nothing in Snowhouse.
3. Load `{customer}_demo_teardown.sql` if it exists. Cross-check it against the spec: every object in the spec must appear in a DROP, and every DROP must name an object in the spec or setup SQL. Add missing DROPs (always the app service if `## App` Mode is hosted; older runbooks lack it). Remove any DROP that fails the ownership rule and say so.

## Step T.2: Inventory what still exists

Run the inventory in `references/teardown-patterns.md` § Inventory. For each candidate record: exists (yes/no), owner, created_on, and comment. Flag, but do not drop, anything whose owner is not the spec's owner role or whose created_on is before the spec's build start; ask about those individually.

## Step T.3: Confirm (the only stop)

Show one table grouped by type: app service, agents, search services, semantic views, governance (row access policies, tags, masking policies, mapping table, GOVERNANCE schema), RBAC roles (functional and database roles, plus users they are revoked from), artifact stage, database, warehouse, compute pool. Mark each row `drop`, `already gone` or `kept (not created by demo)`. Then ask one `ask_user_question`: **Drop these objects?** — Yes, drop all | Drop all except the warehouse | Cancel. Anything else is a cancel. Never infer consent from the original request.

## Step T.4: Drop in dependency order

Run `references/teardown-patterns.md` § Drop order, one statement at a time (no multi-statement batches, so one failure doesn't hide the rest), logging each statement and result. On an error, record it and continue with the remaining statements that don't depend on it.

1. App service (`DROP APPLICATION SERVICE IF EXISTS`), or `snow app teardown --connection <conn>` from the app dir when it still exists locally. Then the app artifact repo `DROP ARTIFACT REPOSITORY IF EXISTS <DB>.PUBLIC.<CUSTOMER_UPPER>_APP_REPO` and `DROP STAGE IF EXISTS <DB>.PUBLIC.<CUSTOMER_UPPER>_APP_CODE` (normally already dropped by the CLI after build). These matter on BYO, where the database is kept. Older demos deployed to `USER$<login>.PUBLIC`: look there too.
2. Agents, then Cortex Search services, then semantic views.
3. ML objects listed in `### Phase 4` (BYO or when the database is kept).
4. Governance: unset row access policies, unset column masking policies, unset tags from every column (find them with `POLICY_REFERENCES` / `TAG_REFERENCES_ALL_COLUMNS`), unset masking policies from tags, drop policies, tags, mapping table, GOVERNANCE schema, revoke account APPLY grants if Phase 2c granted them.
5. RBAC: revoke functional roles from users, drop the functional roles, drop database roles DDL → RW → R per schema.
6. Scratch only: artifact stage, then `DROP DATABASE`. BYO: demo-created schemas only, and the stage only if demo-builder created it.
7. Warehouse (if demo-created and not kept), demo-created compute pool.

## Step T.5: Verify and report

Re-run the inventory. Expected: every `drop` row is now gone. Report three lists: dropped, already gone, **leftovers** (still present, with the error that blocked it and the fix, e.g. a policy still attached or missing privilege). Local files in `{workdir}` are not deleted; list them and leave them to the user. On a Snowhouse build, name `{workdir}/snowhouse/` separately: it holds the customer's mined query patterns and schemas, so suggest deleting it once the demo is done.

Write `### Phase T: Teardown` to the spec (Status `done` | `partial`, Objects dropped, Leftovers, Notes with timestamp from `SELECT CURRENT_TIMESTAMP()::VARCHAR`). If the stage was dropped, the spec on disk is the only copy; say so.

## Output

- Confirmed drop list and the statements run
- Verification: dropped / already gone / leftovers with reasons
- `### Phase T: Teardown` in the spec
