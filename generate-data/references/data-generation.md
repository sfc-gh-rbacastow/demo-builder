# Data Generation Patterns

## Naming Convention

**Default path:** data is generated directly into GOLD.
- Dimensions: `GOLD.DIM_<ENTITY>` (e.g. `GOLD.DIM_CUSTOMER`, `GOLD.DIM_PRODUCT`, `GOLD.DIM_DATE`)
- Facts: `GOLD.FACT_<EVENT>` (e.g. `GOLD.FACT_SALES`, `GOLD.FACT_INVENTORY_SNAPSHOT`)
- Aggregates (optional): `GOLD.AGG_<GRAIN>_<SUBJECT>`, only if the semantic view needs them

**Only if RAW→GOLD transforms:** source-shaped RAW tables, `RAW.<SOURCE_NAME>_<TABLE_NAME>`. Use the source systems below to name them; on the default path, use them only to make column names and values realistic.

| Source System | Example Tables |
|--------------|---------------|
| NetSuite ERP | `NETSUITE_CUSTOMERS`, `NETSUITE_ITEMS`, `NETSUITE_SALES_ORDERS`, `NETSUITE_SALES_ORDER_LINES`, `NETSUITE_WAREHOUSES` |
| Salesforce | `SALESFORCE_ACCOUNTS`, `SALESFORCE_OPPORTUNITIES`, `SALESFORCE_CONTACTS` |
| EDI | `EDI_PURCHASE_ORDERS` (include EDI transaction types: 850, 855, 870, 876) |
| WMS (RF-SMART, etc.) | `RFSMART_INVENTORY` |
| POS / Syndicated | `CIRCANA_POS_DATA`, `NIELSEN_POS_DATA` |
| External data | `COMMODITY_PRICES_WEEKLY`, `ECONOMIC_INDICATORS_MONTHLY`, `WEATHER_DAILY` |

## Volume Guidelines

Row counts scale from the `data_size` input (default: `medium`).

### Configurable Sizing

| data_size | Dimension Tables | Fact / Transaction | Line Items | Date Dim |
|---|---|---|---|---|
| small | 20-30 | 5,000 | 10,000 | auto |
| medium (default) | 20-100 | 50,000-200,000 | 100,000+ | auto |
| large | 100-500 | 500,000+ | 1,000,000+ | auto |

If the user passes a raw number (e.g., `data_size = 10000`), use it as the fact-table target and scale dimensions proportionally (dimension = max(20, target * 0.002)).

Use `medium` unless the user asks for faster iteration (`small`) or explicitly wants larger scale.

### Standard Volumes (medium)

| Table Type | Target Rows | Date Range |
|-----------|------------|------------|
| Customer/Account master | 20-50 | Static |
| Product/Item master | 40-100 | Static |
| Warehouse/Location | 5-15 | Static |
| Sales orders (headers) | 3,000-10,000 | 2-3 years |
| Sales order lines | 50,000-200,000 | 2-3 years |
| Inventory snapshots | 30,000-100,000 | Weekly snapshots, 2-3 years |
| Forecast/Plan data | 30,000-80,000 | 2-3 years |
| POS/Market data | 30,000-60,000 | 2-3 years |
| External signals | 500-5,000 each | 2-3 years |

## Realistic Data Techniques

### Use real names and values
- **Products**: Web search the customer's actual website for real product names, SKUs, brands, categories
- **Customers/Retailers**: Use real retailer names in their industry (Walmart, Kroger, Sysco, etc.)
- **Locations**: Use real city/state/region for their warehouses and distribution centers
- **Pricing**: Use realistic industry pricing (web search for typical price points)

### Deterministic generation with HASH
Use HASH() for deterministic pseudo-random values that are reproducible:

```sql
-- Generate realistic quantities using HASH for determinism
ABS(HASH(warehouse_id, item_id, snapshot_date) % 600) + 300 AS qty_on_hand

-- Seasonal patterns
CASE WHEN MONTH(date_col) IN (10,11,12) THEN base * 1.3  -- holiday bump
     WHEN MONTH(date_col) IN (5,6,7) THEN base * 1.1     -- summer bump
     ELSE base END

-- Growth trend over time
base * (1 + 0.05 * DATEDIFF('year', '2024-01-01', date_col))  -- 5% annual growth
```

### Cross-join pattern for generating fact data
`<SCHEMA>` = GOLD by default, RAW if transforms.
```sql
INSERT INTO <SCHEMA>.<TABLE>
SELECT ...
FROM (SELECT DISTINCT snapshot_date FROM existing_dates) d
CROSS JOIN (SELECT item_id FROM items) p
CROSS JOIN (SELECT warehouse_id FROM warehouses WHERE type = 'Distribution') w
```

### Computed columns at generation time (default path)
On the default path no Dynamic Table derives metrics, so write them as columns in the same INSERT that generates the base values. Compute from the generated values, not independently, so they stay consistent:

```sql
INSERT INTO GOLD.FACT_SALES (..., GROSS_AMOUNT, DISCOUNT_AMOUNT, NET_REVENUE, COGS, GROSS_MARGIN, GROSS_MARGIN_PCT)
SELECT ...,
  qty * unit_price                                   AS gross_amount,
  qty * unit_price * discount_pct                    AS discount_amount,
  qty * unit_price * (1 - discount_pct)              AS net_revenue,
  qty * unit_cost                                    AS cogs,
  qty * (unit_price * (1 - discount_pct) - unit_cost) AS gross_margin,
  ROUND((unit_price * (1 - discount_pct) - unit_cost)
        / NULLIF(unit_price * (1 - discount_pct), 0) * 100, 2) AS gross_margin_pct
FROM (SELECT ..., <generated qty, unit_price, unit_cost, discount_pct> FROM ...) base;
```

Rates (fill rate, on-time %, utilization) follow the same rule: generate numerator and denominator, then derive the rate in the outer SELECT.

### Lot number / ID format patterns
Match industry conventions:
- Lot numbers: `LOT-{YYYYMMDD}-{ITEM_PREFIX}`
- PO numbers: `PO-{YYYYMMDD}-{SEQ}`
- EDI transaction IDs: `EDI-{TYPE}-{YYYYMMDD}-{SEQ}`
- Invoice numbers: `INV-{YYYY}-{SEQ}`

## Data Quality Validation Queries

Run ALL of these before proceeding. `<SCHEMA>` = GOLD by default, RAW if transforms.

```sql
-- 1. Revenue sanity check
SELECT EXTRACT(YEAR FROM order_date) as yr, 
  ROUND(SUM(line_amount)/1e6, 1) as revenue_M
FROM <SCHEMA>.<SALES_LINES> GROUP BY 1 ORDER BY 1;

-- 2. Margin check (must be positive, realistic %)
SELECT AVG(margin_pct), MIN(margin_pct), MAX(margin_pct) 
FROM (SELECT (price - cost) / NULLIF(price, 0) * 100 as margin_pct FROM ...);

-- 3. Referential integrity
SELECT COUNT(*) as orphans FROM <SCHEMA>.<FACT> f 
LEFT JOIN <SCHEMA>.<DIM> d ON f.key = d.key WHERE d.key IS NULL;

-- 4. Date coverage (no gaps)
SELECT MIN(date_col), MAX(date_col), COUNT(DISTINCT date_col), 
  DATEDIFF('day', MIN(date_col), MAX(date_col)) as expected_days
FROM <SCHEMA>.<TABLE>;

-- 5. Distribution check
SELECT column, COUNT(*), COUNT(DISTINCT column), 
  MIN(column), MAX(column), AVG(column)
FROM <SCHEMA>.<TABLE> GROUP BY 1;

-- 6. Volume by segment (realistic distribution)
SELECT segment_col, COUNT(*), ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 1) as pct
FROM <SCHEMA>.<TABLE> GROUP BY 1 ORDER BY 2 DESC;

-- 7. Seasonality check
SELECT MONTH(date_col) as mo, SUM(qty) as total
FROM <SCHEMA>.<TABLE> GROUP BY 1 ORDER BY 1;

-- 8. Growth trend
SELECT DATE_TRUNC('quarter', date_col) as qtr, SUM(revenue) 
FROM <SCHEMA>.<TABLE> GROUP BY 1 ORDER BY 1;

-- 9. NULL check
SELECT column_name, COUNT(*) - COUNT(column_name) as nulls, 
  ROUND((COUNT(*) - COUNT(column_name)) * 100.0 / COUNT(*), 1) as null_pct
FROM <SCHEMA>.<TABLE>;

-- 10. Duplicate check
SELECT key_col, COUNT(*) FROM <SCHEMA>.<TABLE> GROUP BY 1 HAVING COUNT(*) > 1;
```

## Unstructured Data for Search Service

Create a `ANALYTICS.MARKET_INTEL_DOCS` (or similar) table with 10-20 rich text documents:

```sql
CREATE TABLE <DB>.ANALYTICS.<DOCS_TABLE> (
  DOC_ID NUMBER AUTOINCREMENT,
  REPORT_TITLE VARCHAR,
  REPORT_TEXT VARCHAR,       -- Rich, multi-paragraph text (500+ words each)
  REPORT_TYPE VARCHAR,       -- e.g., 'Market Analysis', 'Commodity Intelligence'
  REPORT_DATE DATE,
  CATEGORY VARCHAR,
  AUTHOR VARCHAR
);
```

Content sources (in priority order):
1. Real data from customer website, press releases, industry reports
2. Web search for industry-specific market data, trends, competitive analysis
3. AI-generated content grounded in real industry facts

Each document should be 300-800 words with specific numbers, company names, and actionable insights.
