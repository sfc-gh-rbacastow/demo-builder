# Step 0.5: Preflight

Run before any Snowflake work. Record each result in the spec `## Environment` section. Report all gaps at once with fallbacks — do not stop on the first failure.

## Checks

### 1. Snowflake CLI connection (only when React app is ON)

The snow CLI is needed only for `snow app deploy` in Phase 7. **If React app is OFF, skip this check** and record `snow CLI: skipped`. All other SQL runs through `sql_execute`.

When React app is ON:

1. Read the connection's authenticator from `~/.snowflake/connections.toml` (read only the `authenticator` key; never print secrets).
2. Run the test **in the foreground** (never in the background, so a browser prompt or hang is visible):
   ```bash
   snow --version
   snow connection test --connection <conn> 2>&1
   ```
3. Resolve it **at intake, within STOP 1**, before any build work, when either:
   - the authenticator is a browser login (`oauth_authorization_code` or `externalbrowser`), or
   - the test fails.

   Ask the user to choose one:
   - run `! snow connection test --connection <conn>` once themselves, so the browser login caches a token, then re-test; or
   - pick (or create) a PAT or keypair connection and use that for the deploy.

   Do not start Phase 1 until the test passes on the chosen connection. Record the authenticator and result in the spec.

   **Last resort, still within STOP 1:** if the user still can't get a working snow connection but wants the app, offer local mode (`build-demo-app/SKILL.md` § Local mode) instead of dropping the app. Set `## App` → `Mode: local mode`. Tell them plainly it is local only, not shareable, stops when the terminal closes, and is not hosted in Snowflake. Local mode needs Node 22+.
4. Phase 7 re-tests the connection right before `snow app deploy` (see `build-demo-app/SKILL.md` Step 7.5).

**Common failure:** `connections.toml has too wide permissions`. Fix: `chmod 0600 ~/.snowflake/connections.toml` (tell the user).

If `snow` is not installed, the fallback is a manual deploy step for the app. Record `snow CLI: unavailable`.

### 2. Snowflake role and warehouse
```sql
SELECT CURRENT_ROLE(), CURRENT_WAREHOUSE(), CURRENT_USER();
```
Verify the role can create databases (scratch) or has the expected grants (BYO). If not, stop and tell the user which role is needed. Record this role as `Owner role` in `## Environment`: it owns every object, holds the `_DDL` database roles, and is the policies' unmasked branch.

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

### 6. Snowhouse access (only on the Snowhouse path)

Skip on scratch and BYO and record `Snowhouse: skipped`. On the Snowhouse path (local runtime only):

1. Run `snow --version`. If the snow CLI is missing, the path is unavailable: say so and offer Bring your own data or Build from scratch. Then confirm the `snowhouse` connection exists in `connections.toml`; if it doesn't, the path is unavailable on the same terms. Run `snowhouse-context/references/mining-queries.md` § 0 **in the foreground** with `snow sql -c snowhouse -f <file>` (the connection name defaults to `snowhouse`; ask once if `connections.toml` has none). Never through `sql_execute` and never by switching the active connection.
2. **Pass:** the account is the Snowhouse account and the `JOB_CREDITS_EXTENDED` probe returns a row. Record the role and warehouse.
3. **Fail, within STOP 1:**
   - sign-in needed (browser login, expired token): ask the user to run `! snow sql -c snowhouse -q "select 1"` once, then re-test;
   - privilege error: the role can't read Snowhouse analytics; the user needs a role with that access (and a warehouse);
   - either way, offer to switch the path to Bring your own data or Build from scratch instead.

   Do not start Phase 0S until the probe passes.

## Output

Add to spec `## Environment`:
```markdown
- Preflight:
  - snow CLI: pass | fail (<reason>) | skipped (React app OFF) — authenticator: <authenticator>
  - Role: <ROLE> (sufficient | insufficient)
  - Node: v<X> | unavailable
  - Browser: available | unavailable
  - Web search: available | unavailable
  - Snowhouse: pass (role <ROLE>, warehouse <WH>) | fail (<reason>) | skipped (not Snowhouse path)
```

If any critical check fails (role insufficient, no way to run SQL), stop and tell the user. Non-critical failures (no browser, no web search) get fallbacks and continue.
