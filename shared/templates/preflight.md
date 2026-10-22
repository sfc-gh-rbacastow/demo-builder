# Step 0.5: Preflight

Run before any Snowflake work. Record each result in the spec `## Environment` section. Report all gaps at once with fallbacks — do not stop on the first failure.

## Checks

### 1. Snowflake CLI (`snow`)
```bash
snow --version
snow connection test --connection <conn> 2>&1
```
**Common failure:** `connections.toml has too wide permissions`. Fix: `chmod 0600 ~/.snowflake/connections.toml` (tell the user).

If `snow` is unavailable or broken, the fallback is `sql_execute` for all SQL and a manual deploy step for the app. Record `snow_cli: unavailable` in the spec.

### 2. Snowflake role and warehouse
```sql
SELECT CURRENT_ROLE(), CURRENT_WAREHOUSE(), CURRENT_USER();
```
Verify the role can create databases (scratch) or has the expected grants (BYO). If not, stop and tell the user which role is needed.

### 3. Node.js
```bash
node --version
```
Need 20+. If missing, the React app phase will fail — record `node: unavailable` and skip Phase 7 at intake, or ask the user to install it.

### 4. Browser availability
Try `open_browser` on `https://docs.snowflake.com` followed by `browser_snapshot`. If the snapshot fails:
- Record `browser: unavailable` in the spec
- Phase 7 app verification will stop at rung 3 (agent smoke test) and ask the user to check the UI manually

### 5. Web search
Check whether `web_search` is available. If not:
- Record `web_search: unavailable`
- Research phase falls back to `web_fetch` with known URLs: `{company}.com/about`, `/partnerships`, `/newsroom`, Wikipedia, careers page; plus Seismic and Snowflake docs search
- Brand color extraction uses `web_fetch` only

## Output

Add to spec `## Environment`:
```markdown
- Preflight:
  - snow CLI: pass | fail (<reason>)
  - Role: <ROLE> (sufficient | insufficient)
  - Node: v<X> | unavailable
  - Browser: available | unavailable
  - Web search: available | unavailable
```

If any critical check fails (role insufficient, no way to run SQL), stop and tell the user. Non-critical failures (no browser, no web search) get fallbacks and continue.
