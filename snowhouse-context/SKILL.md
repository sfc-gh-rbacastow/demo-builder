---
name: snowhouse-context
description: "Child of demo-builder (Phase 0S, Snowhouse path only). For an existing Snowflake customer, mine their query patterns, BI tools and table schemas from Snowhouse (read-only, metadata only), then write a harvested context file and a spec summary that the plan, data generation and AI layer use to mirror the customer's real table and metric names over synthetic rows. Snowflake employees only; needs a working snowhouse connection. Triggers: snowhouse demo, demo from customer query patterns, mine customer queries for a demo."
parent_skill: demo-builder
---

Requires: spec `## Intake` with `Path: snowhouse`, `Salesforce account`, optional `Focus terms`; `Runtime: local`; preflight `Snowhouse: pass` (`../shared/templates/preflight.md` check 6).
Produces: `{workdir}/snowhouse/harvested_context.json`, `{workdir}/snowhouse/mined_patterns.sql`, spec `## Snowhouse context`, `### Phase 0S: Snowhouse context`.
Standalone: point me at a demo spec .md whose Path is `snowhouse`.

# Snowhouse Context (demo-builder Phase 0S)

Turns how an existing customer actually queries Snowflake into a demo plan input: the tables they use most (with real names and column types), the metrics and filters they compute, and the BI tools and usage shapes that suggest app tabs and agent workflows. **Only metadata and query shapes leave Snowhouse, never customer rows.**

**Load** `references/mining-queries.md` (every SQL statement), `references/bi-tool-signals.md` (tool detection and usage shape), `references/context-contract.md` (output format and spec mapping).

## Rules

- **Read-only.** Only `SELECT` against Snowhouse. Never create, write or grant anything there.
- **Snowhouse runs through the CLI only:** `snow sql -c snowhouse -f <file> --format json > <out>`. Never `sql_execute` (that is the demo connection) and never switch the active connection. Write each statement to a file under `{workdir}/snowhouse/sql/` first, then run it; save results to files and read them back (avoids NULL-parsing and truncation issues).
- **No customer rows.** Never `SELECT` from a customer table. Allowed: query text, query counts, hashes, table/column metadata, literal values that appear inside the customer's own query text (filter values, CASE labels).
- **Hash identities in SQL** before anything reaches a file: `'U' || LEFT(SHA2(LOWER(USER_NAME)), 6)`; same for emails in BI comments. Never write a raw user name, email or role-to-person mapping.
- **Stay local.** Everything stays under `{workdir}/snowhouse/`. Never upload it to `@<DB>.PUBLIC.ARTIFACTS`, never paste raw mined SQL into the spec, storyline, app or diagram. Account identifiers (deployment, account id, locator) live only in `harvested_context.json` metadata and the spec's `## Snowhouse context`, never in customer-facing outputs.
- **Bound the scan.** Always filter on `DS` and `DEPLOYMENT` + `ACCOUNT_ID`; default window 30 days (speed run: 14); `LEFT(DESCRIPTION::STRING, 4000)`; LIMIT every result.
- Log every Snowhouse statement as a comment in the SQL log under `-- Phase 0S: Snowhouse context (snow sql -c snowhouse, read-only)`. Never in the setup or teardown runbooks.

## Workflow

### Step 0S.1: Resolve the customer (part of STOP 1)

Run `mining-queries.md` § 1. From the Salesforce account name in the spec:
1. Find the exact `SALESFORCE_ACCOUNT_ID`. If more than one name matches, list them; similar names are often different customers.
2. List every Snowflake account for that ID, across all deployments.
3. Compare 7-day SELECT volume by account and BI tool (§ 1c).

Ask once (`ask_user_question`, still STOP 1): which account to mine (default: highest SELECT volume), and which BI tools to include (default: all with ≥ 1% of volume, plus untagged SELECTs only if no tool covers ≥ 50%). Record the choice.

### Step 0S.2: Mine top patterns

`mining-queries.md` § 2. 30 days of `STATEMENT_TYPE_ID = 4096` from `JOB_CREDITS_EXTENDED`, grouped by `QUERY_PARAMETERIZED_HASH`, ranked by `exec_count * distinct_users`. Apply spec `Focus terms` as `ILIKE` filters on the query text. Keep the top 200 (speed run: 50). For Sigma, group by workbook + tile instead of hash (`bi-tool-signals.md`).

### Step 0S.3: Pick the hot tables

`mining-queries.md` § 3: count table references (`FROM`/`JOIN` three- and two-part names) across the kept patterns, weighted by exec count. Drop BI scratch objects (`bi-tool-signals.md` § Exclude). Keep the top 6-12 tables in one connected cluster (they join to each other in the mined SQL). If the hot tables form several unrelated clusters, keep the largest and note the others as `other_focus_areas`.

### Step 0S.4: Pull schemas

`mining-queries.md` § 4: `SCHEMA_ETL_V` → `TABLE_ETL_V` → `TABLE_COLUMN_ETL_V` for the kept tables (name, type, ordinal, nullable; `DELETED_ON IS NULL`). Classify each table fact or dimension (numeric measures + many FKs → fact). Infer keys and relationships from the join clauses in the mined SQL; mark each `confidence: mined` (seen in joins) or `inferred` (name match only).

### Step 0S.5: Extract semantic patterns

`mining-queries.md` § 5, over the kept patterns only:
- **Metrics:** `SUM/COUNT/AVG(...)` expressions with the column aliases the BI tool used (aliases are the business names).
- **Conditional and ratio metrics:** `SUM(CASE WHEN ...)`, A / B pairs, `%`, rate, share.
- **Derived dimensions:** `CASE WHEN ... END AS alias`.
- **Common filters:** WHERE predicates in > 20% of patterns, with their literal values.
- **Snapshot tables:** `MAX(date)`, balance / stock / inventory / snapshot columns → semi-additive.
- **Shared dimensions:** the same key grouped across several facts.
- **Categorical values:** distinct literals per column seen in `IN (...)`, `=` and CASE labels (these seed synthetic categories).

### Step 0S.6: Usage shape → deliverables

`bi-tool-signals.md` § Usage shape: per tool, turn reports/workbooks/tiles, sessions, journeys and schedules into candidates: app tabs (one per top report family), agent workflows (multi-step journeys), and sample questions (top patterns phrased in business terms).

### Step 0S.7: Write outputs

Write per `references/context-contract.md`:
- `{workdir}/snowhouse/harvested_context.json` (the full contract)
- `{workdir}/snowhouse/mined_patterns.sql` (the kept patterns, comments stripped, identities hashed; local reference only)
- spec `## Snowhouse context` (summary) and `### Phase 0S: Snowhouse context` (Status, Files, Notes: account chosen, window, pattern and table counts, tools, gaps)

Then run the leak check on the spec section (`context-contract.md` § Leak check). Continue to Phase 1 (research, light) or straight to Step 1.5 if research is off.

## Verification

- `harvested_context.json` parses, has ≥ 4 tables with columns, ≥ 1 relationship, ≥ 5 metrics and ≥ 8 eval questions. Fewer: widen the window to 60 days or drop focus terms once, then continue with what there is and say so.
- No raw email, user name or `@` address in any file under `{workdir}/snowhouse/` except hashed `U…` keys (`grep -E '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}'` returns nothing).
- Spec `## Snowhouse context` contains no SQL text.
- Speed run: only the JSON-parses check and the email grep.

## Outputs (write to `### Phase 0S: Snowhouse context`)

- Status: done / failed (fallback taken: byo / scratch)
- Files: `{workdir}/snowhouse/harvested_context.json`, `{workdir}/snowhouse/mined_patterns.sql`
- Notes: Salesforce account, deployment + account chosen, window, tools, patterns kept, tables kept, other focus areas, gaps
