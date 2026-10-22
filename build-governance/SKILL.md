---
name: build-governance
description: "Child of demo-builder (Phase 2c, optional). Build tag-based governance for a demo database: tags (PII_TYPE, SENSITIVITY, ROW_FILTER_KEY), tag-based masking policies, a row access policy with mapping table, and entitlement roles ({DB}_PII_VIEWER, _NON_PII_VIEWER, _ALL_ROWS). Requires Standard RBAC (Phase 2b). Selecting Governance at intake auto-selects RBAC. Runs standalone given a demo spec .md path. Triggers: demo governance, demo tags, demo masking, demo row access, tag-based masking, row-level security demo, PII viewer roles."
parent_skill: demo-builder
---

Requires: spec `## Intake` (Governance ticked, Standard RBAC ticked, Path, pipeline flag), `## Environment` (Database, Schemas, Warehouse), `### Phase 2b: Standard RBAC` done. GOLD tables must exist (default path: after Phase 2; pipeline path: after Phase 3 Step 3.2).
Produces: `<DB>.GOVERNANCE` schema with tags, masking policies, row access policy, mapping table; entitlement roles `{DB}_PII_VIEWER`, `{DB}_NON_PII_VIEWER`, `{DB}_ALL_ROWS`; tags on every PII and sensitive column across all layers (RAW, SILVER, GOLD when pipeline; GOLD only otherwise); row access policy on every table with a filter dimension. Writes `### Phase 2c: Governance` and appends `-- Phase 2c` SQL to the log.
Standalone: point me at a demo spec .md. Re-running: `CREATE OR REPLACE` is safe for policies and tags; entitlement roles use `IF NOT EXISTS`.

# Build Governance (demo-builder Phase 2c)

**Runs if "Governance" is ticked at intake** (default ON). Selecting Governance auto-selects Standard RBAC — this is enforced at intake and noted in the form.

**BYO path:** governance tags only the columns detected as PII or financial in the user's existing tables. It never creates fake data or adds columns to the user's database.

**Requires:** Standard RBAC (Phase 2b) and GOLD tables. On the default path, GOLD exists from Phase 2 generate-data. On the pipeline path, GOLD exists after Phase 3 Step 3.2 (GOLD Dynamic Tables).

**Load** `references/governance-patterns.md` for the exact SQL.

Log every statement to the SQL log under `-- ── Phase 2c: Governance ── start: <ISO> ──` … `end: <ISO>` (see `../shared/sql-runbook.md` § Phase timing).

## Design overview

Governance creates objects in `<DB>.GOVERNANCE` and enforces access through **tags and entitlement roles**:

1. **Tags** classify columns: `PII_TYPE` (email, phone, name, etc.), `SENSITIVITY` (financial), `ROW_FILTER_KEY` (marks the row-filter dimension).
2. **Masking is tag-based**: masking policies are attached to tags via `ALTER TAG ... SET MASKING POLICY`. Tagging a column auto-applies the matching policy — no per-column `ALTER TABLE ... SET MASKING POLICY` needed.
3. **Row access is NOT tag-based** (direct attach is simpler and GA). The `ROW_FILTER_KEY` tag identifies which tables carry the filter dimension; the build phase uses the tag inventory to find them and attaches the row access policy to each table directly.
4. **Entitlement roles** (`{DB}_PII_VIEWER`, `{DB}_NON_PII_VIEWER`, `{DB}_ALL_ROWS`) are what the policies check via `IS_ROLE_IN_SESSION`. They layer onto the functional roles from Phase 2b.

### Access matrix

| Functional role | Rows | PII/sensitive | Mechanism |
|---|---|---|---|
| `{DB}_ADMIN` | all | unmasked | inherits `ALL_ROWS` + `PII_VIEWER` |
| `{DB}_ANALYST` | all | masked | mapping table wildcard `*` + inherits `NON_PII_VIEWER` |
| `{DB}_ENGINEER` | filtered | masked | mapping table specific entries + inherits `NON_PII_VIEWER` |

**Why ANALYST doesn't get the ALL_ROWS role:** the RBAC hierarchy is `ANALYST → ENGINEER → ADMIN` (ENGINEER inherits ANALYST). Granting `ALL_ROWS` to ANALYST would leak it to ENGINEER. Instead, ANALYST sees all rows through the mapping table wildcard.

## Step 2c.1: Create governance schema and objects

Create the `GOVERNANCE` schema, tags, masking policies, row access policy, mapping table, and entitlement roles — all from `references/governance-patterns.md` §§ 1–5. Grant the entitlement roles to the functional roles per the access matrix.

### APPLY privileges

Grant `APPLY TAG`, `APPLY MASKING POLICY`, and `APPLY ROW ACCESS POLICY` on account to `{DB}_ADMIN` only. (These are needed to attach tags and policies; no other functional role gets them.)

## Step 2c.2: Tag every PII and sensitive column

Scan GOLD tables (and RAW and SILVER when Full data pipeline is on) for columns that match the categories in `references/governance-patterns.md` § 6. For each match, apply the appropriate tag. Because the masking policies are attached to the tags (step 2c.1), the columns are automatically masked upon tagging.

For Dynamic Tables use `ALTER DYNAMIC TABLE` instead of `ALTER TABLE`.

**Guard:** before tagging, confirm no masking policies are already applied directly to these columns (from a prior Phase 3 masking step). If any exist, unset them first — a column cannot have both a direct policy and a tag-based policy.

## Step 2c.3: Tag filter columns and attach row access policy

1. **Tag** the row-filter dimension column (e.g. `REGION`) on every GOLD table that has it, using `ROW_FILTER_KEY`.
2. **Populate the mapping table** (`<DB>.GOVERNANCE.ROW_ACCESS_MAPPING`):
   - `{DB}_ANALYST` → `*` (all values)
   - `{DB}_ENGINEER` → 2-3 specific values from the generated data (query `SELECT DISTINCT <filter_col>` from a fact table to get the values)
3. **Find tables** with the `ROW_FILTER_KEY` tag using `INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS`.
4. **Attach** the row access policy to each table using the tagged column as the policy argument.

Also tag filter columns on RAW and SILVER tables when Full data pipeline is on, and attach the row access policy there too.

## Step 2c.4: Verify

Run the access-matrix tests from `references/governance-patterns.md` § "Access-matrix test" and from `../shared/verification.md` § Governance. Test each role in its own batch with `USE SECONDARY ROLES NONE`. Run tests sequentially (they share one session).

**Required checks (every cell of the access matrix):**

| Check | ADMIN | ANALYST | ENGINEER |
|---|---|---|---|
| Row count (all regions vs. subset) | all | all | subset |
| PII column (real vs. masked) | real value | `***MASKED***` | `***MASKED***` |
| Financial column (real vs. NULL) | real value | NULL | NULL |

Also verify:
- Tags are applied: `SELECT * FROM TABLE(INFORMATION_SCHEMA.TAG_REFERENCES_ALL_COLUMNS('<DB>.GOVERNANCE.PII_TYPE', 'TAG'))` returns the expected columns.
- Row access policy is attached: `SELECT * FROM TABLE(INFORMATION_SCHEMA.POLICY_REFERENCES(POLICY_NAME => '<DB>.GOVERNANCE.ROW_FILTER'))` returns the expected tables.

End with `USE ROLE ACCOUNTADMIN; USE SECONDARY ROLES ALL;`.

### Demo proof

Record a demo proof query for the final summary and as a suggested demo question. The same query run as ADMIN, ANALYST, and ENGINEER shows three different results:

```
-- Demo proof: run as each functional role to show governance
SELECT REGION, COUNT(*) AS ROWS,
       <sample_pii_col> AS SAMPLE_PII,
       <sample_financial_col> AS SAMPLE_FINANCIAL
FROM <DB>.GOLD.<TABLE>
LIMIT 10;
```

## Outputs (write to `### Phase 2c: Governance`)

- Status: done / failed / skipped
- Objects: GOVERNANCE schema FQN, tags (FQNs), masking policies (FQNs), row access policy FQN, mapping table FQN, entitlement roles
- Tagged columns: list of `<TABLE>.<COL> → <TAG> = '<value>'`
- Row access tables: list of tables with the row access policy attached
- Access-matrix results: pass/fail per role per check
- Demo proof query: the exact SQL and its three-role output
- Notes: anything defaulted or skipped

## Important rules

### Re-apply after CREATE OR REPLACE

`CREATE OR REPLACE TABLE` (or `CREATE OR REPLACE DYNAMIC TABLE`) silently drops all tags and row access policies on that table. Any phase that rebuilds a governed table must re-run that table's governance block from the governance apply script, then re-check the governance matrix for that table.

The governance generator should emit per-table blocks so a single table can be re-governed without re-running the whole script.

### DT owner and masking

Dynamic Tables refresh as their owner (typically ACCOUNTADMIN). The entitlement roles (PII_VIEWER, ALL_ROWS) must roll up to SYSADMIN, so ACCOUNTADMIN sees unmasked PII and all rows during refresh. If that grant chain is broken, GOLD DTs silently fill with `***MASKED***` and lose rows.

**Verification:** after governance, force-refresh one GOLD DT and assert its row count is unchanged.

### What to mask

Mask cost, margin, compensation, and payout. **Keep the headline revenue metric unmasked** so the ANALYST agent demo still works. This is a judgment call documented here so it doesn't have to be made ad hoc each run.

### One-query access check per role

Instead of many individual checks, use one query per role that returns a pass/fail row set:
```sql
USE ROLE <DB>_<ROLE>; USE SECONDARY ROLES NONE; USE WAREHOUSE <WH>;
SELECT CURRENT_ROLE() AS role,
  (SELECT LISTAGG(DISTINCT REGION, ',') WITHIN GROUP (ORDER BY REGION) FROM <DB>.GOLD.<FACT>) AS regions_visible,
  (SELECT COUNT(*) FROM <DB>.GOLD.<FACT>) AS fact_rows,
  (SELECT <PII_COL> FROM <DB>.GOLD.<DIM> ORDER BY 1 LIMIT 1) AS pii_sample,
  (SELECT SUM(<FIN_COL>) FROM <DB>.GOLD.<FACT>) AS fin_sample;
```
ADMIN: all regions, real PII, real numbers. ANALYST: all regions, `***MASKED***`, NULL. ENGINEER: subset of regions, `***MASKED***`, NULL.

## Troubleshooting

- `Tag already has a masking policy for this data type`: a tag supports one policy per data type. Drop the existing policy attachment first with `ALTER TAG ... UNSET MASKING POLICY`.
- `Column already has a masking policy`: unset the direct policy before tagging. A column cannot have both a direct masking policy and a tag-based one — the direct policy takes precedence, so remove it.
- `Row access policy already attached`: a table can have only one row access policy. Drop the old one first.
- `Cannot drop tag / Cannot drop masking policy`: the tag or policy is in use. Unset it from all columns/tags first (see teardown).
- `Mapping table not accessible`: the row access policy references the mapping table. The functional roles need `SELECT` on `<DB>.GOVERNANCE.ROW_ACCESS_MAPPING`. Grant it to the `GOVERNANCE_R` database role if one exists, or directly to each functional role.
