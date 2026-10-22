#!/usr/bin/env python3
"""Semantic View + VQR Generator for demo-builder.

Holds each verified query once. Outputs:
  sv.sql      — CREATE OR REPLACE SEMANTIC VIEW with auto-escaped VQRs
  vqr_test.sql — plain SQL to run every VQR as a batch (verify before creating the SV)

Usage:
  1. Copy this file into {workdir}/
  2. Edit the configuration section below with your demo's tables, relationships,
     facts, dimensions, metrics, and verified queries
  3. Run: python3 sv_generator.py
  4. Execute vqr_test.sql to verify all queries return correct results
  5. PUT sv.sql to the stage and EXECUTE IMMEDIATE FROM

All placeholders (<DB>, <COMPANY>, etc.) must be replaced with real values before running.
"""

import os

# ── Configuration ──────────────────────────────────────────────
# Replace everything below with your demo's actual definitions.

DB = '<DB>'
SCHEMA = 'ANALYTICS'
SV_NAME = '<COMPANY>_ANALYTICS_SV'
SV_COMMENT = '<Company> analytics: <domain description>'
ANALYST_EMAIL = '<user>@<domain>.com'
VERIFIED_AT = 1700000000  # Unix epoch seconds

# Tables: (alias, fqn, pk, synonyms_tuple, comment)
TABLES = [
    ('F', f'{DB}.GOLD.FACT_SALES', 'SALE_ID', "('sales', 'orders')", 'Sales transactions'),
    ('D', f'{DB}.GOLD.DIM_CUSTOMER', 'CUSTOMER_ID', "('customer', 'buyer')", 'Customer master'),
]

# Relationships: (name, child_alias, fk_col, parent_alias)
RELATIONSHIPS = [
    ('F_TO_D', 'F', 'CUSTOMER_ID', 'D'),
]

# Facts block (raw DDL lines, indented)
FACTS = """    F.AMOUNT AS AMOUNT comment = 'Sale amount'"""

# Dimensions block (raw DDL lines, indented)
DIMS = """    D.CUSTOMER_NAME AS CUSTOMER_NAME comment = 'Customer name',
    D.REGION AS REGION comment = 'Customer region' SAMPLE_VALUES ('East', 'West') IS_ENUM,
    F.REGION AS REGION comment = 'Sale region' SAMPLE_VALUES ('East', 'West') IS_ENUM"""

# Metrics block (raw DDL lines, indented)
METRICS = """    F.TOTAL_SALES AS SUM(F.AMOUNT) comment = 'Total sales'"""

# AI_SQL_GENERATION instructions (will be single-quoted in the output)
AI_SQL_GENERATION = """TABLE USAGE GUIDE:
- Use F for all revenue and volume questions joined to D for customer attributes.
RULES:
- Default to current year when no period specified.
- Round currency to whole dollars."""

# Verified queries: (name, question, is_onboarding, sql)
VQRS = [
    ('sales_by_region', 'What are total sales by region?', True,
     f"SELECT F.REGION, SUM(F.AMOUNT) AS TOTAL_SALES FROM {DB}.GOLD.FACT_SALES F GROUP BY 1 ORDER BY 2 DESC"),
    ('top_customers', 'Who are the top 10 customers by sales?', True,
     f"SELECT D.CUSTOMER_NAME, SUM(F.AMOUNT) AS TOTAL_SALES FROM {DB}.GOLD.FACT_SALES F JOIN {DB}.GOLD.DIM_CUSTOMER D ON D.CUSTOMER_ID = F.CUSTOMER_ID GROUP BY 1 ORDER BY 2 DESC LIMIT 10"),
]

# ── Generator (do not edit below) ─────────────────────────────

def esc(s: str) -> str:
    """Escape single quotes for SQL string literals."""
    return s.replace("'", "''")

def generate():
    # Build TABLES block
    tables_lines = []
    for alias, fqn, pk, syns, cmt in TABLES:
        tables_lines.append(
            f"    {alias} AS {fqn} PRIMARY KEY ({pk}) WITH SYNONYMS = {syns} comment = '{esc(cmt)}'")
    tables_block = ',\n'.join(tables_lines)

    # Build RELATIONSHIPS block
    rels_lines = []
    for name, child, fk, parent in RELATIONSHIPS:
        rels_lines.append(f"    {name} AS {child}({fk}) REFERENCES {parent}")
    rels_block = ',\n'.join(rels_lines)

    # Build VQR block
    vqr_lines = []
    for name, question, onboarding, sql in VQRS:
        ob = 'TRUE' if onboarding else 'FALSE'
        vqr_lines.append(
            f"    {name} AS (QUESTION '{esc(question)}' "
            f"VERIFIED_AT {VERIFIED_AT} ONBOARDING_QUESTION {ob} "
            f"VERIFIED_BY '(ANALYST = ''{esc(ANALYST_EMAIL)}'')'\n"
            f"      SQL '{esc(sql)}')")
    vqr_block = ',\n'.join(vqr_lines)

    sv_sql = f"""CREATE OR REPLACE SEMANTIC VIEW {DB}.{SCHEMA}.{SV_NAME}
  TABLES (
{tables_block}
  )
  RELATIONSHIPS (
{rels_block}
  )
  FACTS (
{FACTS}
  )
  DIMENSIONS (
{DIMS}
  )
  METRICS (
{METRICS}
  )
  comment = '{esc(SV_COMMENT)}'
  AI_SQL_GENERATION '{esc(AI_SQL_GENERATION)}'
  AI_VERIFIED_QUERIES (
{vqr_block}
  );"""

    # VQR test file: plain SQL, one per query, separated by semicolons
    vqr_test = ';\n'.join(sql for *_, sql in VQRS) + ';'

    # Write outputs
    workdir = os.path.dirname(os.path.abspath(__file__))
    sv_path = os.path.join(workdir, 'sv.sql')
    test_path = os.path.join(workdir, 'vqr_test.sql')

    with open(sv_path, 'w') as f:
        f.write(sv_sql)
    with open(test_path, 'w') as f:
        f.write(vqr_test)

    print(f"Generated {len(VQRS)} VQRs")
    print(f"  sv.sql:       {len(sv_sql):,} bytes -> {sv_path}")
    print(f"  vqr_test.sql: {len(vqr_test):,} bytes -> {test_path}")

if __name__ == '__main__':
    generate()
