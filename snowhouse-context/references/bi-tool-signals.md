# BI tool signals and usage shape (Phase 0S)

`JOB_CREDITS_EXTENDED.TOOL` attributes each query to a tool. The SQL text usually carries more: report, workbook and tile names that become app tabs, and session patterns that become agent workflows. Adapted from the semantic-harvester source skills.

## Detection and what to extract

| Tool (`TOOL` value) | Marker in SQL text | Extract | Group patterns by |
|---|---|---|---|
| Sigma | `-- Sigma Σ {json}` | `sourceUrl` → workbook (strip `-<20-24 char id>`) and tile (`displayNodeId`); `kind` = `adhoc` / `screenshot` (scheduled) / `export`; `email` (hash it) | workbook + tile (filter literals explode hashes) |
| Tableau | query tag `tableau-query-origins` | workbook, worksheet / dashboard names | worksheet |
| MicroStrategy | `/* ... Projectname: '...' - Reportname: '...' - Reportid: '...' */` | project, report name, report id (use `JOB_ETL_V`, where `DESCRIPTION` is text) | report id |
| Looker | `-- Looker Query Context '{json}'` | explore / history slug | explore |
| Power BI (`MSFT PowerBI`) | service account / client; mode via `SESSION_ETL_V.CLIENT_ENVIRONMENT:APPLICATION` (MashupEngine / gateway = Import, ReportServer = DirectQuery) | DirectQuery patterns carry the metrics; Import patterns show tables only | hash |
| ThoughtSpot | `tsQueryId:` | answer / liveboard type | hash |
| dbt | `/* {"app": "dbt", "node_id": ...} */` | model names (table lineage only, not demo questions) | node |
| Hex, Omni, SAP BOBJ, Cognos, QuickSight, other | tool-specific comment or tag; Cognos often shows as untagged, detect by service user | report / document names when present | hash |

Parse markers in Python over the saved results. Sigma example:
```python
import re, json, hashlib
m = re.search(r"-- Sigma Σ (\{[^\n]*\})", sql)
j = json.loads(m.group(1)) if m else {}
workbook = re.sub(r"-[A-Za-z0-9]{20,24}$", "", (re.search(r"/workbook/([^/?]+)", j.get("sourceUrl", "")) or [None, ""])[1])
user_key = "U" + hashlib.sha256(j.get("email", "").lower().encode()).hexdigest()[:6] if j.get("email") else None
```
For session and schedule analysis, compute in Snowhouse SQL with the hash already applied (`'U' || LEFT(SHA2(LOWER(<email or USER_NAME>)), 6)`), never by pulling raw identities.

## Exclude

BI scratch and system objects are not demo tables: Sigma `PC_SIGMA_DB.*` and CSV uploads, MicroStrategy temp tables (random 12-14 character names like `T5ABC12DEF001`), Tableau `#Tableau_*` temp tables, `INFORMATION_SCHEMA`, `SNOWFLAKE.ACCOUNT_USAGE`, and any `TMP_` / `TEMP_` / `_STG` tables when a non-staging peer exists.

## Usage shape → demo deliverables

| Signal | Demo deliverable |
|---|---|
| A report / workbook / worksheet family with many patterns and users | **App tab** named in business terms after it (top 3-5 families) |
| Scheduled runs (`kind = screenshot` / `export`, same hour daily or weekly) | **Dashboard tab** with the KPIs those runs compute; storyline: "replaces the scheduled report" |
| Journeys: the same user goes from report A to B within 60 minutes, or long multi-tile sessions | **Agent workflow** and agent sample question that answers A then B in one ask |
| Many short sessions on single records (lookups with a key filter) | **Record lookup** question for the agent; app detail panel if React app is on |
| Tables in the patterns that aren't in the kept cluster | `other_focus_areas` (offer as a follow-up demo) |

Sessions: same hashed user + same report/workbook, gaps ≤ 30 minutes. Journeys: `LEAD()` over a user's sessions ordered by start, next session within 60 minutes on a different report. Keep counts only (sessions, users, median minutes), not per-user rows.
