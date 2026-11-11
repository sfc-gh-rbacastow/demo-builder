# Execution Rules

These rules apply to every phase. They exist because of real failures in production runs.

## 1. File-first execution

Any SQL over ~5 KB (semantic views, governance scripts, large data generation, agent DDL) must be:
1. Written to a local file with the file-write tool (e.g. `{workdir}/sql/phase5_sv.sql`)
2. Uploaded: `PUT file://{workdir}/sql/phase5_sv.sql @<DB>.PUBLIC.ARTIFACTS/sql/ AUTO_COMPRESS=FALSE OVERWRITE=TRUE;`
3. Executed: `EXECUTE IMMEDIATE FROM @<DB>.PUBLIC.ARTIFACTS/sql/phase5_sv.sql;`

Never paste large SQL inline into `sql_execute`. The token cost is enormous and iteration is slow.

**Speed run:** run SQL inline; file-first only for one statement over ~50 KB (see `SKILL.md` § Speed run).

**The ARTIFACTS stage is created in Phase 0 on every runtime** (not just snowflake) because file-first execution needs it. The DB must exist first, so Phase 2.1 (CREATE DATABASE) runs inline, then the stage is created immediately after.

**Setup and teardown assembly:** `{customer}_demo_setup.sql` is the concatenation of the per-phase SQL files in order. The SQL log is the same thing. This replaces manual per-statement logging.

## 2. No heredocs, no inline multi-line shell scripts

**Never use heredocs** (`python3 - <<'EOF'`, `cat > f <<'EOF'`). They hang in persistent zsh terminals. Write scripts and SQL with the file-write tool, then execute the file.

**Never use inline multi-line scripts** in the shell. Write the script to a file, make it executable if needed, and run it. Use absolute paths — commands may run from a different directory than expected.

## 3. Row-count assertion after every INSERT

After every INSERT, immediately run:
```sql
SELECT COUNT(*) FROM <table>;
```
If the count is 0 or doesn't match expectations, **stop and fix before the next dependent INSERT**. Speed run: one `UNION ALL` count after the dims and one after the facts. Never batch dimension and fact inserts without per-table counts.

**Why:** A silent 0-row INSERT (from a legal but wrong join pattern) can cascade through every downstream fact table, producing a demo with no data and no error.

## 4. Phase timestamps from a real clock

Phase start and end timestamps must come from:
```sql
SELECT CURRENT_TIMESTAMP()::VARCHAR;
```
or the system `date` command. Never write timestamps by hand. Record them in the SQL log header:
```sql
-- ── Phase 2: Data generation ── start: <real_timestamp> ──
...
-- ── Phase 2: Data generation ── end: <real_timestamp> ──
```

## 5. Background execution for long commands

`npm install`, `npm run build`, `snow app deploy`, and any command expected to take more than 30 seconds must run with `run_in_background` and output redirected to a log file:
```bash
mkdir -p {workdir}/logs && cd {workdir}/app && npm install --include=dev --no-audit --no-fund > {workdir}/logs/npm.log 2>&1; echo EXIT $? >> {workdir}/logs/npm.log
```
Poll the log with `tail -3 {workdir}/logs/<log>`. Logs go under `{workdir}/logs/`, never `/tmp`, so parallel builds don't overwrite each other. A closed terminal must not kill the process.

**While the app deploys (~4-5 min):** build the architecture diagram and assemble runbooks. Don't idle.

## 6. Parenthesization

Always parenthesize mixed AND/OR filters in SQL:
```sql
WHERE (a OR b) AND c AND d   -- correct
WHERE a OR b AND c AND d      -- wrong: AND binds tighter
```

## 7. Absolute paths

Always use absolute paths in bash commands. The working directory may not be what you expect. Prefer writing output to a file and reading it over piping.
