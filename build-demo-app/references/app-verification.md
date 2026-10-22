# App Verification Ladder

Report the highest rung reached in the final summary.

## Rungs

1. **Events check:** `snow app events` shows `Ready` with no stack traces.
2. **API SQL check:** each API route's SQL executes directly in Snowflake and returns the expected KPI values.
3. **Agent smoke test:** each agent answers a sample question via `DATA_AGENT_RUN` (see `../build-ai-layer/references/ai-layer.md` § Agent Smoke Test).
4. **Browser screenshot:** a browser snapshot shows tabs rendered and KPIs non-empty, with no console errors.
5. **Chat verification:** the chat panel streams an answer with a chart in the browser.

## Fallback

If rungs 4-5 are not possible (browser unavailable — check the spec's preflight results), say so in the final summary and ask the user to load the URL and confirm:

> "The app is deployed at `<URL>`. I verified rungs 1-3 (events, API SQL, agent smoke test). Browser tools are unavailable, so I could not verify the UI renders correctly. Please open the URL and confirm the tabs, KPIs, and chat panel work."

Never claim the app works if you haven't verified at least rung 3.

## Governance story in the app

The app's `querySnowflake` runs with the service (owner) token, which is typically ACCOUNTADMIN. This means the app UI shows **unmasked data** by default, which undercuts the governance demo.

Options to present honestly:
- Deploy the app owned by `{DB}_ANALYST` so masking flows through the UI
- Use `callersRights: true` in `lib/snowflake.ts` so masking follows the viewer's role
- Add a role-switcher UI element that runs queries as different roles to show the masking difference
- Run the demo proof query (from Phase 2c) directly in the chat to show three-role results

Document which approach was used in the Phase 7 outputs.
