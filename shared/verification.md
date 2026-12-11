# Phase Verification Gates

**Speed run:** run only an object-existence check per phase and skip the redo loop (see `SKILL.md` § Speed run).

Run after every phase completes. On failure, mark the phase `failed` in its `### Phase N` subsection, redo it once, and if the retry also fails, stop and tell the user exactly what failed and why.

## Checks

### 1. Expected files exist and are non-empty

After any phase that produces files (research brief, test queries, architecture diagram HTML, app source, SQL log, runbooks), verify each file:
- Exists at the expected path
- Is not empty (file size > 0)
- For `.sql` files: contains at least one SQL statement (not just comments)
- For `.html` files: contains `<html` or `<!DOCTYPE`
- For `.md` files: contains at least one non-blank line

### 2. Expected Snowflake objects exist

After phases that create Snowflake objects, verify with SHOW or DESCRIBE:

| Phase | Objects to verify |
|---|---|
| 2 Data generation | Database, schemas, all tables (SHOW TABLES IN SCHEMA) — count matches expected |
| 2b Standard RBAC | `SHOW DATABASE ROLES IN DATABASE <DB>` has `_R/_RW/_DDL` for every data schema; `SHOW ROLES LIKE '<DB>_%'` has exactly ANALYST and ENGINEER; `SHOW GRANTS OF ROLE` on each lists only SYSADMIN and users (never the other functional role); `SHOW GRANTS TO ROLE <OWNER_ROLE>` includes every `_DDL`; access matrix (§ 4) passes |
| 2c Governance | Tags exist (SHOW TAGS IN SCHEMA <DB>.GOVERNANCE); masking policies exist (SHOW MASKING POLICIES IN SCHEMA <DB>.GOVERNANCE); row access policy exists; no roles beyond ANALYST and ENGINEER (`SHOW ROLES LIKE '<DB>_%'`); governance access matrix (§ 6) passes |
| 3 Transform & govern | Dynamic Tables if pipeline ON (SHOW DYNAMIC TABLES in SILVER and GOLD); GOLD tests pass |
| 4 ML | ML schema objects |
| 5 AI layer | Semantic view (DESCRIBE SEMANTIC VIEW), search service (SHOW CORTEX SEARCH SERVICES), agents (SHOW AGENTS); if Standard RBAC, `SHOW GRANTS TO ROLE <DB>_ANALYST` and `<DB>_ENGINEER` list them |
| 7 Demo app | Hosted: `SHOW APPLICATION SERVICES` lists the service with a `url` (allow ~5 min warm-up), and `compute_pool` matches the spec's Compute (serverless, or the managed pool when it fell back); logs via `snow app events` with no time window, never event-table queries for serverless. Local mode: `http://localhost:3000` returns 200; deploy checks skipped |

### 2a. Architecture diagram content (if Architecture diagrams selected)

After Phase 6, verify the architecture HTML reflects reality:
- Each medallion layer that exists (RAW → Bronze, SILVER → Silver, GOLD → Gold) appears as a layer card, and no card is drawn for a layer that wasn't built
- Every agent, semantic view, Cortex Search service, masking / row access policy and tag name appears (grep for the names)
- Sources column lists the spec's `Key source systems` (or BYO source databases); Consume column shows the app service name (if Phase 7 ran) and a CoWork link per agent
- No `<script`, and every CSS selector is scoped under `.sf-arch`
- No unfilled model tokens: `grep -c '{{' {workdir}/demo-architecture.html` returns 0 (the file starts from `build-architecture/assets/demo-architecture-model.html`)
- **Color palette check:** extract all hex colors from the HTML and verify only the allowed Snowflake Corporate 2024 palette is used:
```bash
grep -oiE '#[0-9a-f]{3,8}' {workdir}/demo-architecture.html | tr '[:lower:]' '[:upper:]' | sort -u
```
The only allowed values are: `#29B5E8`, `#000000`, `#11567F`, `#5B5B5B`, `#FFFFFF`, `#F4F5F7`, `#75CDD7`, `#FF9F36`, `#D45B90`, `#7D44CF`. Any other hex color is a failure — the diagram must use only the Snowflake brand palette, never customer brand colors. (Exception: `rgba(0,0,0,...)` shadow values are allowed.)

Use SHOW/DESCRIBE, not INFORMATION_SCHEMA — it's faster and works cross-schema.

### 3. No unfilled placeholders in the app

After Phase 7 (app scaffold, branding and deploy), scan every file in `{workdir}/app/` for the regex pattern `<[A-Z][A-Z_]+>`:
```bash
grep -rn '<[A-Z][A-Z_]*>' {workdir}/app/ --include='*.ts' --include='*.tsx' --include='*.css' --include='*.yml' --include='*.json' | grep -v node_modules | grep -v 'SNOWFLAKE_SECRET_<NAME>'
```
Any match (except `SNOWFLAKE_SECRET_<NAME>` patterns in snowflake.ts comments) means placeholders were not filled. List each one with file and line.

### 4. RBAC access matrix (if Standard RBAC)

After Phase 2b, test each functional role against each schema, one check per batch, run sequentially, each starting `USE ROLE <role>; USE SECONDARY ROLES NONE;` (secondary roles otherwise let ACCOUNTADMIN mask a failure; parallel calls share the session). Queries are in `build-rbac/references/rbac-patterns.md` § Access-matrix test.

| Role | RAW | SILVER | GOLD | ML | ANALYTICS |
|---|---|---|---|---|---|
| `<DB>_ANALYST` | denied | denied | read, DML denied | read | read |
| `<DB>_ENGINEER` | read/write, CREATE denied | read/write, CREATE denied | read/write, CREATE denied | read/write, CREATE denied | read/write, CREATE denied |
| `<OWNER_ROLE>` | create | create | create | create | create |

Skip columns for schemas that don't exist. BYO: ANALYST reads and ENGINEER writes in each source schema; the owner role creates only in the AI-object schema. Every cell must match; a role that can read something it should not is a failure. Restore `USE ROLE <OWNER_ROLE>; USE SECONDARY ROLES ALL;` afterwards.

**Pipeline path deferral:** on the pipeline path, GOLD is empty until Phase 3.2, so the ANALYST-GOLD cells of the matrix can't pass in Phase 2b. Defer those cells to the Phase 3.3 verification.

### 5. Teardown covers every RBAC and governance role (if Standard RBAC / Governance)

After final assembly produces the teardown SQL, verify it lists every role the setup SQL creates:
1. Extract all `CREATE ROLE` and `CREATE DATABASE ROLE` names from `{customer}_demo_setup.sql`.
2. Extract all `DROP ROLE` and `DROP DATABASE ROLE` names from `{customer}_demo_teardown.sql`, plus all `REVOKE ROLE ... FROM USER` names.
3. Every role in the setup must appear in both a REVOKE and a DROP in the teardown. Any missing role is a failure — add it before finishing. The expected set is exactly `{DB}_ANALYST`, `{DB}_ENGINEER` and the per-schema database roles; any other `CREATE ROLE` in the setup (e.g. a leftover `{DB}_ADMIN` or entitlement role) is a failure too.

On BYO, the teardown must drop only roles demo-builder created (the two functional roles and the per-schema access database roles). It must NOT drop any pre-existing roles from the user's databases.

### 6. Governance access matrix (if Governance)

After Phase 2c, test each functional role for both row access and masking. Run sequentially, one batch per role, each starting `USE ROLE <role>; USE SECONDARY ROLES NONE; USE WAREHOUSE <WH>;`. Queries are in `build-governance/references/governance-patterns.md` § "Access-matrix test".

| Check | OWNER | ANALYST | ENGINEER |
|---|---|---|---|
| Row count (all regions vs. subset) | all regions | all regions | 2-3 regions only |
| PII column (real value vs. masked) | real value | `***MASKED***` | `***MASKED***` |
| Financial column (real value vs. NULL) | real value | NULL | NULL |

Every cell must match. Additionally verify:
- Tags are applied: `SELECT * FROM TABLE(INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS('<DB>.GOVERNANCE.PII_TYPE', 'TAG'))` returns expected columns.
- Row access policy is attached: `SELECT * FROM TABLE(INFORMATION_SCHEMA.POLICY_REFERENCES(POLICY_NAME => '<DB>.GOVERNANCE.ROW_FILTER'))` returns expected tables.

Restore `USE ROLE <OWNER_ROLE>; USE SECONDARY ROLES ALL;` afterwards.

When a verification check fails:
1. Log the failure: which check, what was expected, what was found.
2. Mark the phase `failed` in its `### Phase N` subsection with the reason.
3. Redo the phase once.
4. Re-run verification.
5. If the retry also fails: stop, show the user the specific failure and ask how to proceed.

Do not retry more than once. Do not silently continue past a failed verification.

### 7. Final summary must state UI verification level (if Phase 7 ran)

The final summary must state which rung of the app verification ladder (`build-demo-app/SKILL.md` § Step 7.6) was reached. Never claim the app works without verifying at least rung 3 (agent smoke test). If the browser is unavailable, say so and ask the user to confirm.

### 7b. Snowhouse privacy (Snowhouse path only)

After Phase 0S and again at final assembly:
- `{workdir}/snowhouse/` exists only locally: `LIST @<DB>.PUBLIC.ARTIFACTS` shows no `snowhouse/` path and no `mined_patterns` or `harvested_context` file.
- No raw identities: `grep -rnE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}' {workdir}/snowhouse/` returns nothing.
- Customer-facing outputs pass the leak check in `snowhouse-context/references/context-contract.md` § Leak check (no deployment, account id, locator, org name, Salesforce id, email or hashed user key).
- The spec's `## Snowhouse context` contains no SQL text.

A failure here blocks the final summary until fixed.

### 7a. Demo storyline (Phase F)

`{customer}_demo_storyline.md` exists and has the one-line story, at least 2 insights with numbers, and a demo flow. When React app is ON and Phase 7 passed, it also has an App clickthrough section. Every number in it must come from a query logged under `-- Phase F` in the SQL log. A failure here is reported in the final summary but never blocks it.

### 7. Teardown (Phase T)

After `teardown-demo` runs, re-run its inventory (`teardown-demo/references/teardown-patterns.md` § Inventory). Every object on the confirmed drop list must return zero rows. Any survivor is a leftover: report it with the blocking error and fix. Objects marked `kept (not created by demo)` must still exist; if one is gone, stop and tell the user.

The teardown runbook must also include `DROP APPLICATION SERVICE` when `## App` Mode is hosted.
