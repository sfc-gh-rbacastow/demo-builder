# Phase Verification Gates

Run after every phase completes. On failure, mark the phase `failed` in the status tracker, redo it once inline (not as a background agent), and if the retry also fails, stop and tell the user exactly what failed and why.

## Checks

### 1. Expected files exist and are non-empty

After any phase that produces files (research brief, test queries, architecture HTML, app source, SQL log, runbooks), verify each file:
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
| 3 Transform & govern | Dynamic Tables if transforms ON (SHOW DYNAMIC TABLES), masking policies (SHOW MASKING POLICIES), role (SHOW ROLES LIKE), grants |
| 4 ML | ML schema objects |
| 5 AI layer | Semantic view (DESCRIBE SEMANTIC VIEW), search service (SHOW CORTEX SEARCH SERVICES), agents (SHOW AGENTS) |
| 7 Demo app | Application service (after deploy) |

Use SHOW/DESCRIBE, not INFORMATION_SCHEMA — it's faster and works cross-schema.

### 3. No unfilled placeholders in the app

After Phase 7a (scaffold + branding) and again after Phase 7 (final app), scan every file in `{workdir}/app/` for the regex pattern `<[A-Z][A-Z_]+>`:
```bash
grep -rn '<[A-Z][A-Z_]*>' {workdir}/app/ --include='*.ts' --include='*.tsx' --include='*.css' --include='*.yml' --include='*.json' | grep -v node_modules | grep -v 'SNOWFLAKE_SECRET_<NAME>'
```
Any match (except `SNOWFLAKE_SECRET_<NAME>` patterns in snowflake.ts comments) means placeholders were not filled. List each one with file and line.

### 4. Status tracker update

After verification (pass or fail), update the phase's row in `## Status Tracker` with the new status and timestamp. On failure, add the reason in the Note column.

## Retry logic

When a verification check fails:
1. Log the failure: which check, what was expected, what was found.
2. Update the status tracker to `failed` with the reason.
3. Redo the phase inline (in the main session, not a background agent).
4. Re-run verification.
5. If the retry also fails: stop, show the user the status tracker and the specific failure, and ask how to proceed.

Do not retry more than once. Do not silently continue past a failed verification.
