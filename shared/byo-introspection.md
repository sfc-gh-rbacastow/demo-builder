# BYO Introspection (demo-builder Phase 0, BYO path only)

Requires: spec `## Intake` with Path = byo and Source databases.
Produces: spec `## Environment`, `## Personas & questions`, and `### Phase 0: BYO introspection`.
Standalone: point me at a demo spec .md whose Intake names the source databases.

If the user chose BYO:

1. **Database name(s)** come from the spec's `## Intake` (`Source databases`). Just databases, not schemas.

2. **Introspect each database:**

   **Inventory and structure:**
   ```sql
   SHOW SCHEMAS IN DATABASE <DB>;
   SHOW TABLES IN DATABASE <DB>;
   SHOW VIEWS IN DATABASE <DB>;
   SHOW SEMANTIC VIEWS IN DATABASE <DB>;
   ```

   **Primary keys and foreign keys** — run these for each schema to discover the relationship graph:
   ```sql
   SHOW PRIMARY KEYS IN DATABASE <DB>;
   SHOW IMPORTED KEYS IN DATABASE <DB>;
   ```
   This gives you the full PK/FK graph across all tables. Use it to map which tables reference which, and identify fact tables (many FKs) vs. dimension tables (referenced by many FKs) vs. junction/bridge tables (composite PK with 2+ FKs and few other columns).

   **Sample data** — for 3-5 representative tables across schemas:
   ```sql
   DESCRIBE TABLE <DB>.<SCHEMA>.<TABLE>;
   SELECT * FROM <DB>.<SCHEMA>.<TABLE> LIMIT 10;
   ```

   **Existing semantic views** — if `SHOW SEMANTIC VIEWS` returned results, describe each to extract curated metadata:
   ```sql
   DESCRIBE SEMANTIC VIEW <DB>.<SCHEMA>.<SV_NAME>;
   ```
   Extract column descriptions, defined relationships, metrics, and dimensions. This is reusable context — if a semantic view already describes a table well, reuse its definitions rather than rebuilding from scratch in Phase 5.

3. **Classify tables:**
   Using the PK/FK graph and column metadata, classify each table:
   - **Dimension / lookup** — single PK, referenced by other tables via FK, has name/label columns, relatively low row count
   - **Fact / event** — has multiple FK columns pointing to dimensions, date/timestamp columns, numeric measure columns, high row count
   - **Junction / bridge** — composite PK made of 2+ FKs, few non-FK columns (represents many-to-many relationships)
   - **Aggregate / summary** — pre-computed rollups (period-level aggregates, running totals)

   This classification directly informs Phase 5: dimensions become semantic view entities, facts become the metric source, and FK relationships become semantic view joins.

4. **Analyze what the data represents:**
   - Identify the business domain (finance, healthcare, retail, supply chain, etc.)
   - Identify the key entities and how they relate (using the FK graph)
   - Identify the likely personas who own or consume this data (analyst, ops manager, portfolio manager, executive, etc.)
   - Note the high-value questions this data could answer
   - Summarize any existing semantic view coverage and what gaps remain

5. **Show the findings inline, no stop.** Present the inferred domain, table classification (fact/dim/junction), entity-relationship summary and inferred personas in one block. Audience and must-answer questions come from the spec's `## Personas & questions` (collected at intake); where intake left them at default, fill them from these findings and mark them "inferred".

6. **Write the findings to the demo spec:**
   - `## Environment`: database(s), warehouse, workdir. Schemas = the existing schemas; no RAW/SILVER/GOLD are created.
   - `## Personas & questions`: target personas and key questions.
   - `### Phase 0: BYO introspection` under `## Phase outputs`: Status, the table classification map, the FK relationship graph (which tables join on which keys), existing semantic view metadata, the business domain, and a note that all discovered tables are treated as **gold-layer data**.

7. **Next: Phase 2b if Standard RBAC is ticked, then Phase 5.** `build-rbac` creates `<S>_R/_RW/_DDL` database roles for each source schema the demo uses (ANALYST gets `_R`, ENGINEER gets `_RW`; `_DDL` goes to the owner role only on the AI-object schema, never on the user's schemas) and the two functional roles `<DB>_ANALYST` and `<DB>_ENGINEER` named after the first source database. The teardown drops those roles but never the databases. Then the orchestrator starts `build-ai-layer`, which reads the spec. The classification, FK graph, personas and semantic view metadata written here shape the semantic view design, agent prompts, VQRs and sample questions.

Append every statement run here to the SQL log under `-- Phase 0: BYO introspection` (read-only SHOW/DESCRIBE/SELECT; the teardown never touches these databases).
