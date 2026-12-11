---
name: research-company
description: "Child of demo-builder (Phase 1). Runs standalone given a demo spec .md path, or interactively given a company name. Research a company and summarize how Snowflake fits their business, including business units and personas to target. Use when: user names a company and wants a profile, industry context, competitive landscape, or Snowflake positioning, or demo-builder runs it inline after intake. Triggers: research company, company research, company overview, prospect research, account research, company profile, tell me about [company], how does Snowflake fit [company], industry pain points, competitive landscape, what does [company] do, prep for meeting, discovery prep, account planning."
parent_skill: demo-builder
---

Requires: spec `## Intake` (company, focus). Interactive use needs only a company name.
Produces: `{workdir}/research-{company}.md` brief, the selected domain and use case; fills `pending-research` values in `## Branding` and `## Personas & questions`; writes `### Phase 1: Research & discovery`.
Standalone: point me at a demo spec .md, or just name a company.

# Company Research

SE pre-engagement research skill. Given a company name, build a comprehensive profile covering their business, industry landscape, technology stack, regulatory environment, competitive positioning, and Snowflake fit — plus tailored discovery questions and a manual follow-up checklist. Delivered as both a chat summary and a saved markdown file.

## When to Use

- Before a discovery call or account planning session
- As the optional first step of `demo-builder` (scratch path), where its output feeds Phase 1 discovery: business units, personas, pain points, and source systems

## Workflow

### Non-interactive mode (when run by demo-builder)

When invoked by `demo-builder` (or given a demo spec), skip the Step 1 prompt and the Stopping Points: do not ask the user anything. Read the company from the spec, run the research, write the brief to `{workdir}/research-{company}.md`, run the Discovery steps below, then update the spec. Return the file path when done.

**Snowhouse path (light pass):** the customer is already a Snowflake customer and `## Snowhouse context` already shows their data and BI tools. Research only the company (what it does, how it makes money, industry and pain points), 3 personas, and brand colors and logo. Skip tech-stack and source-system discovery and job-posting searches; take source systems and tools from `## Snowhouse context`. Never put Snowhouse account identifiers in the brief.

### Step 1: Get Company Name

If the user hasn't already provided a company name, ask for one. Accept a company name, URL, or ticker symbol.

### Step 2: Research the Company

Run these searches to gather a comprehensive picture:

**Company & financials:**
1. Web search: `"[company]" business overview what do they do`
2. Web search: `"[company]" revenue funding valuation public private employees`
3. Web search: `"[company]" annual report 10-K investor relations strategic priorities`

**Industry & market:**
4. Web search: `"[company industry]" market trends challenges 2025 2026`
5. Web search: `"[company industry]" regulatory compliance requirements`

**Technology landscape:**
6. Web search: `"[company]" data platform cloud provider technology stack`
7. Web search: `"[company]" job postings data engineer data architect analytics` (job postings are the best public signal for tech stack and priorities)
8. Web search: `"[company]" digital transformation AI machine learning initiative`

**Strategic news:**
9. Web search: `"[company]" 2025 OR 2026 strategy initiative partnership acquisition`

**Competitive landscape:**
10. Web search: `"[company]" competitors market position vs` (identify business competitors)
11. Web search: `"[company]" Databricks OR "data warehouse" OR "data lake" OR Snowflake OR BigQuery OR Redshift` (identify data platform competitors)

**Snowflake fit:**
12. Search Snowflake product docs: `[company's industry] use cases data challenges`
13. Search Snowflake product docs: `[company's industry] compliance security governance`
14. Seismic search: `[company name]` and `[company's industry] battlecard`

For searches that depend on industry classification (4, 5, 12-14), use the primary industry identified from earlier results.

### Step 3: Synthesize

Combine the research into the structure defined in the Output section. Key principles:
- **Factual grounding**: cite sources; flag anything unverified or inferred
- **Snowflake positioning**: frame around their specific pain points and strategic goals, not generic product features
- **Competitor context**: note current/likely data platforms factually — identify where Snowflake differentiates without disparaging
- **Recency**: prefer information from the last 12 months
- **Role-aware**: when generating discovery questions and business drivers, consider different stakeholder perspectives (CIO/CTO, VP Data/Analytics, Finance, Line of Business)

### Step 4: Deliver

1. **Present** the full research in the chat using the output structure below
2. **Save** to a markdown file at `./company-research-[company-slug].md` (lowercase, hyphens for spaces)
3. Tell the user where the file was saved

## Output

Use this structure for both the chat summary and the saved file:

```
# [Company Name] — SE Research Brief

*Research date: [date]*

## Company Overview
- **What they do**: core business in 2-3 sentences
- **Industry**: primary industry and sub-verticals
- **Founded / HQ**: year, location
- **Size**: employee count range, public/private
- **Revenue / Valuation**: latest available figures (cite source and date)
- **Key products/services**: the main things they sell or operate
- **Leadership**: CEO and other notable executives (if found in research)

## Core Business Lines
Bullet list of their major business segments or product areas.

## Industry Landscape
- **Market trends**: 3-4 key trends shaping their industry right now
- **Regulatory environment**: key compliance requirements (e.g., GDPR, HIPAA, PCI-DSS, SOX, industry-specific regs)
- **Emerging technologies**: AI/ML, real-time analytics, or other tech trends impacting their sector

## Technology & Data Landscape
- **Cloud providers**: AWS, Azure, GCP, or on-prem — whatever is known
- **Data platforms**: current or likely data/analytics stack (Databricks, legacy DW, etc.)
- **Key vendors & tools**: notable technology partnerships or platforms identified from press, case studies, or job postings
- **Key technology initiatives**: AI/ML programs, digital transformation, modernization efforts
- **Confidence level**: [High/Medium/Low] — flag whether tech stack info is confirmed (press releases, case studies) or inferred (job postings, industry norms)

## Industry Pain Points & Data Challenges
3-5 bullet points on the data and analytics challenges typical in their industry, tied to this company's specific situation where possible.

## Potential Business Drivers
Anticipated priorities based on industry research and company goals, organized by stakeholder perspective:
- **Executive (CEO/CFO)**: e.g., cost optimization, revenue growth, M&A integration
- **Technology (CIO/CTO/VP Eng)**: e.g., cloud migration, platform consolidation, AI readiness
- **Data & Analytics (CDO/VP Analytics)**: e.g., data democratization, self-service BI, real-time insights
- **Line of Business**: e.g., customer experience, operational efficiency, speed to market

## How Snowflake Fits
High-level positioning of Snowflake's value for this company, framed around their specific pain points and strategic initiatives. Not a product pitch — a narrative connecting their challenges to platform capabilities.

## Competitive Landscape & Differentiation
- **Business competitors**: who they compete with in their market
- **Data platform landscape**: what platforms they likely use or are evaluating
- **Snowflake differentiators**: 2-3 specific areas where Snowflake excels relative to their current/likely stack (e.g., cross-cloud governance, near-zero maintenance, data sharing, Marketplace ecosystem)

## Discovery Questions
Tailored open-ended questions organized by theme. These should be informed by the research — not generic. Example themes:
- **Current environment**: "What challenges are you facing with your current data environment?"
- **Strategic priorities**: "What are your top data and analytics priorities for the next 12 months?"
- **Pain points**: "Where are you spending the most time on manual processes or workarounds?"
- **Success criteria**: "What does success look like for your team?"
- **Scale & growth**: "What challenges are slowing your ability to scale?"
Include 8-12 questions total, avoiding leading questions. Focus on understanding pain points and desired outcomes.

## Security & Compliance Alignment
How Snowflake addresses the regulatory requirements identified for their industry. Reference specific Snowflake capabilities (encryption, RBAC, auditing, data governance, compliance certifications) mapped to their regulatory needs.

## Recent News & Strategic Initiatives
3-5 recent developments (last 12 months) relevant to their data strategy or that create Snowflake conversation opportunities.

## Manual Follow-Up Checklist
Items that require human action or tools CoCo cannot access:
- [ ] **LinkedIn Sales Navigator**: Look up key stakeholders — CIO, VP Data/Analytics, CDO, IT Directors. Note career backgrounds to tailor messaging.
- [ ] **Org chart**: Identify decision-makers vs. influencers vs. champions
- [ ] **Mutual connections**: Check for warm introductions via your network
- [ ] **10-K / Annual report deep read**: [link if found] — review risk factors, IT spending commentary, strategic priorities in management's own words
- [ ] **G2 / Gartner Peer Insights**: Check reviews of their current data platforms for pain points
- [ ] **Internal Snowflake systems**: Check Salesforce for existing opportunities, prior engagement history, AE notes
- [ ] **Pre-meeting agenda**: Draft and share agenda with prospect before meeting

## Sources
Links to key sources used in the research.
```

## Stopping Points

- ✋ If multiple companies match the name (e.g., "Mercury" could be several), ask the user to disambiguate before researching
- ✋ If Seismic or Snowflake docs return no useful results, note the gap in the output rather than blocking

## Notes

- The quality of financial and tech-stack data varies significantly between public and private companies. Flag confidence level when data is sparse.
- Web search results are point-in-time; include the research date in the saved file header.
- Job postings are often the best public signal for a company's technology stack, data maturity, and strategic priorities. Prioritize this source for tech landscape.
- If the user asks follow-up questions about the company, answer from the research already gathered before running new searches.
- Discovery questions should be specific to findings, not boilerplate. If research reveals they use Databricks, ask about their experience with it. If they recently acquired a company, ask about data integration challenges.

## Discovery & use case (demo-builder Phase 1)

Run after the brief is written, when part of demo-builder.


*Scratch path only — skipped for BYO.*

**Goal:** Understand the customer, their data landscape, and define the demo use case.

### Step D1.1: Locate source materials (only if a docs folder is open)

Run Steps D1.1-D1.2 only if the user has an active folder open in the editor that contains source documents. Otherwise skip Steps D1.1-D1.2 and rely on the research brief. If a folder is open, scan it for:
- Meeting transcripts, call notes, discovery docs
- Architecture diagrams (PNG, PDF, PPT)
- Data dictionaries, ERDs, schema docs
- Competitor/market research

Do not stop to ask where documents live.

### Step D1.2: Analyze documents (only if Step D1.1 found documents)

Read all available documents. Extract:

| Category | What to capture |
|----------|----------------|
| **Company profile** | Industry, size, PE/public, HQ, key brands/products |
| **Current data stack** | ERP, CRM, planning tools, BI tools, iPaaS, cloud provider |
| **Pain points** | Manual processes, data silos, forecast accuracy, governance gaps |
| **Source systems** | Every system that generates data they care about |
| **Use case** | The primary demo narrative (demand forecasting, customer 360, supply chain, etc.) |
| **Governance needs** | PII, financial data, RBAC requirements — assume masking is always needed |

### Step D1.2b: Data domain

The business area to model comes from the spec's `## Intake` Focus. Do not ask again here. If Focus is left at its default (single business line, or the user named the domain), use the domain implied by the user's request and the research brief.

The domain shapes everything downstream: schema design, data generation, semantic view metrics, and agent personas.

### Step D1.3: Echo the use case

State the selected data domain and proposed use case in one short block, and write it to the outputs. No stop here; the intake form already covered it.

### Outputs (write to `### Phase 1: Research & discovery`)

- Status: done / failed
- Files: the research brief path
- Notes: selected domain, use case summary, personas, key source systems, brand colors and logo found
- Replace any `pending-research` values in `## Branding` and `## Personas & questions` with what the research found

