# Demo Storyline (Finalizer)

Runs once, after the final verification gate and before the final summary. Turns what was built into a story the SE can tell: what the data shows, in the customer's own business language, why it matters, and how to walk through it live. The reader is an SE who knows Snowflake but is **not** an expert in the customer's domain.

Requires: spec `## Intake`, `## Plan`, `## Story signals`, `## Personas & questions`, `## Phase outputs` (Phase 5 done). Uses the research brief `{workdir}/research-{customer}.md` if it exists. On BYO, `## Story signals` may be empty: derive the story from the data (see Step 1).

Output: `{workdir}/{customer}_demo_storyline.md`. Record it under `### Phase F: Demo storyline` in the spec.

## Rules

- **Every number comes from a query run now.** Run each query against GOLD (or through the semantic view) and quote the result. Never reuse the expected values from `## Story signals` without re-checking them, and never round in a way that changes the story. If a signal didn't land (the result is flat or reversed), say so in the storyline and drop it from the walkthrough. Don't paper over it.
- **Use the domain's language, then translate it.** Name each metric the way the customer's industry does (e.g. "same-store sales", "days sales outstanding", "HCP call reach", "load factor"). The first time a term appears, add a one-line plain-English gloss in parentheses, plus why an executive in that business cares about it.
- **Lead with business impact, not features.** Each insight follows *what happened → why it matters to them (money, risk, time, customers) → what Snowflake let us see or do*. Mention a Snowflake capability only where it carries the point.
- **Tie it to the customer.** Link insights to the pain points and initiatives in the research brief when one exists. Never claim the synthetic data is the customer's real data. Say "in this demo dataset" where it could be misread.
- **Snowhouse path:** the tables and metrics are the customer's own, so say so, and say plainly the rows are synthetic. Add a short **What this demo reflects** section after the business context: "Built from your <N> most-run query patterns over <window> across <tools>; table and metric names are yours, every row is synthetic." Map each insight to the report family it came from (`## Snowhouse context` → usage shape). Never include the deployment, account id, locator, organization name, user counts by person, or any mined SQL. Run the leak check in `snowhouse-context/references/context-contract.md` § Leak check before the final summary.
- **Keep it short enough to read on the way to the meeting:** about 1-2 pages.

## Step 1: Gather the facts

1. Read `## Story signals`. For each signal, run a query that measures it (reuse the data-test assertion from Phase 2/3 where one exists) and capture the actual value.
2. Run 3-5 headline KPI queries from the semantic view's main metrics: total volume or value, trend over the history window (YoY), and the top and bottom segments by the main dimension. These set the scene before the signals.
3. **BYO, or when there are fewer than 3 signals:** find the story in the data. Look for the biggest YoY movers, a segment far from the mean, a concentration (e.g. top 10% of customers = X% of revenue), or a seasonality spike. Pick the 3 strongest and treat them as signals.
4. If Governance ran, take the demo proof query results (owner vs ANALYST vs ENGINEER) from `### Phase 2c`.
5. Log the queries in the SQL log under `-- Phase F: Demo storyline` with real timestamps (`execution-rules.md` § 4). They are read-only, so they don't go in the setup SQL.

## Step 2: Write the storyline file

Use this structure in `{customer}_demo_storyline.md`:

```markdown
# {Company} Demo Storyline

## The one-line story
{One sentence the SE can say to open the meeting, e.g. "Your Northeast stores are losing basket share to a competitor launch, and you can see it 6 weeks earlier with Snowflake."}

## Business context (60-second primer)
- What {Company} does and how it makes money, in 2-3 bullets
- The 3-5 metrics this business runs on, each with a plain-English gloss and why leadership watches it
- The pain points / initiatives from research that this demo speaks to

## What this demo reflects (Snowhouse path only)
- Built from your {N} most-run query patterns over {window} across {tools}; table and metric names are yours, every row is synthetic
- Report families mirrored: {family → app tab / agent question}, ...

## What the data shows
For each insight (3-4, strongest first):
### {n}. {Insight headline in business terms}
- **The finding:** {metric} {moved from X to Y / is Z} in {segment, period}. (Query result, verbatim numbers.)
- **Why it matters:** {impact in their terms: revenue at risk, margin, churn, compliance exposure, ...}
- **How to show it:** {exact question to ask the agent, or the app tab/filter}; expected answer: {short}
- **If they ask "so what?":** {the follow-up insight or action this enables}

## Governance moment (if Governance ran)
- What to show: the same question as ANALYST vs ENGINEER vs owner, and what each sees
- Business framing: {e.g. "regional managers only see their own stores; PII is masked for analysts"}

## Demo flow (recommended order, ~15-20 min)
1. Open: the one-line story + the business context (1-2 min)
2. {Step}: {where (app tab / agent / Snowsight)} — {what to click or ask} — {what to say} (~N min)
...
N. Close: {tie back to their initiative}; next step to propose

## App clickthrough (only if React app ON)
{see Step 3}

## Questions to expect
- 3-5 likely customer questions (domain and Snowflake) with a one-line answer or "follow up after"

## Watch-outs
- Signals that didn't land, data quirks, slow queries, agent questions that answer poorly in testing. Avoid these live.
```

## Step 3: App clickthrough (React app ON only)

Build this from the app as built, not the plan: read `### Phase 7` and the deployed tabs (the `## App` tabs and Phase 7 notes; check the app source in `{workdir}` if unclear). Skip this section if Phase 7 failed, and say so in Watch-outs.

For each tab, in demo order:
- **Tab:** {name}. **What's on screen:** the KPIs and charts that matter, and which to point at first
- **Click path:** filters/selections to make (e.g. "set Region = Northeast, compare last 2 quarters")
- **What to say:** 1-2 sentences in domain terms that link it to an insight above
- **Hand-off:** how this leads into the next tab

Then the **chat moment:** 2-3 questions to type into the app's chatbot, in order (one simple question, one that hits a story signal, one follow-up that drills in or asks "why"), each with what a good answer looks like. Use questions that passed the Phase 5 VQR / smoke tests or the Step 7.6 ladder. If the ladder didn't reach chat (below rung 3), say to demo chat from Snowsight or CoWork instead.

If the app runs in local mode, note that the clickthrough must happen on the SE's laptop (`http://localhost:3000`).

## Speed run

Same file, shorter: the one-line story, a 3-bullet business context, up to 3 insights (one query each, no extra KPI sweep), a 5-step demo flow, and the clickthrough limited to the tab order plus 2 chat questions. Skip "Questions to expect".

## Final summary hook

In the final summary, right after the first line (app URL), show **The one-line story** and the **Demo flow** steps inline, so the SE sees them without opening the file. Put the storyline file in the Links block under Files.
