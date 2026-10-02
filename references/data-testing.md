# Data Testing Reference (CRITICAL)

Data quality testing is the MOST IMPORTANT task in the demo build. The threshold for acceptance is very high. Run every test below against BOTH the RAW layer (Phase 2.4) and the GOLD layer (Phase 3.4).

## 1. Distribution Tests (Non-Uniformity)

Synthetic data must NOT look uniform. Real-world data has skew, outliers, and natural clustering.

### 1.1 Numeric Distribution Check
```sql
-- Run for EVERY key numeric column (revenue, rates, hours, scores, etc.)
SELECT
  '<TABLE>.<COLUMN>' AS col,
  COUNT(*) AS cnt,
  ROUND(AVG(col), 2) AS mean,
  ROUND(STDDEV(col), 2) AS stddev,
  ROUND(STDDEV(col) / NULLIF(AVG(col), 0) * 100, 1) AS cv_pct,  -- coefficient of variation
  ROUND(PERCENTILE_CONT(0.10) WITHIN GROUP (ORDER BY col), 2) AS p10,
  ROUND(PERCENTILE_CONT(0.25) WITHIN GROUP (ORDER BY col), 2) AS p25,
  ROUND(MEDIAN(col), 2) AS p50,
  ROUND(PERCENTILE_CONT(0.75) WITHIN GROUP (ORDER BY col), 2) AS p75,
  ROUND(PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY col), 2) AS p90,
  ROUND(MIN(col), 2) AS min_val,
  ROUND(MAX(col), 2) AS max_val
FROM <TABLE>;
```

**Acceptance criteria:**
- Coefficient of variation (CV%) should be > 15% for most columns. If it's < 5%, the data is too uniform.
- P10 and P90 should be meaningfully different. If P10 = P90, all values are clustered.
- There should be a reasonable spread between min and max.

### 1.2 Categorical Distribution Check
```sql
-- Run for EVERY categorical/dimension column
SELECT col, COUNT(*) AS cnt,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 1) AS pct
FROM <TABLE>
GROUP BY col
ORDER BY cnt DESC;
```

**Acceptance criteria:**
- Categories should NOT be equally distributed unless that's realistic.
- Top category should typically have 2-5x the count of the bottom category.
- No single category should dominate > 80% unless that's realistic for the domain.

### 1.3 Cross-Dimension Distribution
```sql
-- Check that fact data varies meaningfully across dimensions
SELECT dim_col, ROUND(AVG(metric), 2) AS avg_metric, ROUND(STDDEV(metric), 2) AS stddev
FROM <FACT> f JOIN <DIM> d ON f.key = d.key
GROUP BY dim_col
ORDER BY avg_metric DESC;
```

**Acceptance criteria:**
- Averages should differ across dimension values. If all regions have the same avg revenue, the data is fake.
- There should be "winners" and "losers" — some communities/regions/products perform better than others.

## 2. Referential Integrity

```sql
-- Run for EVERY FK relationship
SELECT '<FACT>-><DIM>' AS relationship, COUNT(*) AS orphans
FROM <FACT> f
LEFT JOIN <DIM> d ON f.fk_col = d.pk_col
WHERE d.pk_col IS NULL;
```

**Acceptance criteria:** Zero orphans for ALL relationships.

## 3. Time Series Tests

### 3.1 Seasonality
```sql
SELECT EXTRACT(MONTH FROM date_col) AS mo, ROUND(AVG(metric), 2) AS avg_val
FROM <TABLE>
GROUP BY mo ORDER BY mo;
```

**Acceptance criteria:**
- Monthly averages should NOT be flat. There should be visible peaks and troughs.
- Peaks should align with business reality (e.g., senior living occupancy dips in winter, rises in spring).

### 3.2 Year-over-Year Growth
```sql
SELECT EXTRACT(YEAR FROM date_col) AS yr, ROUND(SUM(metric), 2) AS total
FROM <TABLE>
GROUP BY yr ORDER BY yr;
```

**Acceptance criteria:** There should be a growth trend (typically 3-8% annually) unless the narrative calls for decline.

### 3.3 Date Coverage
```sql
SELECT MIN(date_col), MAX(date_col),
  COUNT(DISTINCT DATE_TRUNC('month', date_col)) AS months_covered,
  DATEDIFF('month', MIN(date_col), MAX(date_col)) + 1 AS expected_months
FROM <TABLE>;
```

**Acceptance criteria:** months_covered should equal expected_months (no gaps).

## 4. Business Logic Tests

### 4.1 Key Ratios Within Industry Norms
Research the customer's industry norms and verify:
- Revenue ranges, margins, costs per unit
- Occupancy/utilization rates
- Staffing ratios
- Conversion rates
- Growth rates

### 4.2 Mathematical Correctness
```sql
-- Verify computed columns
SELECT COUNT(*) AS mismatches
FROM <TABLE>
WHERE ABS(computed_col - (col_a + col_b + col_c)) > 0.01;
```

### 4.3 Hierarchy Tests
```sql
-- Verify natural ordering (e.g., memory care > assisted > independent for pricing)
SELECT category, ROUND(AVG(price), 2)
FROM <TABLE>
GROUP BY category
ORDER BY AVG(price) DESC;
```

## 5. Volume and Coverage

### 5.1 Row Counts
```sql
SELECT '<TABLE>' AS tbl, COUNT(*) AS cnt FROM <TABLE>
UNION ALL ...
```

### 5.2 Geographic Distribution
```sql
SELECT region, country, COUNT(DISTINCT entity_id) AS entities, SUM(some_measure) AS total
FROM <TABLE> JOIN <DIM> ...
GROUP BY region, country
ORDER BY total DESC;
```

### 5.3 Dimension Coverage in Facts
```sql
-- Every dimension value should appear in fact tables
SELECT d.dim_val, COUNT(f.key) AS fact_rows
FROM <DIM> d LEFT JOIN <FACT> f ON d.key = f.fk
GROUP BY d.dim_val
HAVING fact_rows = 0;
```

**Acceptance criteria:** No dimension values with zero fact rows (unless they represent brand-new/inactive entities).

## 6. GOLD-Specific Tests (Phase 3.4 only)

### 6.1 DT Refresh Status
```sql
SHOW DYNAMIC TABLES IN SCHEMA <DB>.GOLD;
-- All should have scheduling_state = 'ACTIVE' and rows > 0
```

### 6.2 Masking Verification
```sql
USE ROLE <CUSTOMER>_ANALYST;
SELECT * FROM <DB>.GOLD.<TABLE> LIMIT 5;
-- Financial columns should be NULL, PII columns should be '***MASKED***'
USE ROLE ACCOUNTADMIN;
```

### 6.3 Pre-VQR Testing
Run every planned VQR query directly against GOLD tables BEFORE creating the semantic view. Every query must return sensible, non-empty results.

## Fixing Common Problems

| Problem | Fix |
|---------|-----|
| Uniform distributions | Add noise with `HASH(id, 'salt') % range` using varied salts. Add community-specific multipliers. |
| No seasonality | Add `1 + 0.15 * SIN(2 * PI() * (MONTH - peak_month) / 12)` seasonal factors |
| All regions identical | Add region-specific base rates (e.g., West Coast 15% higher than Midwest) |
| Missing outliers | Explicitly create 5-10% of rows with 2-3x normal values |
| Flat growth | Add `1 + growth_rate * DATEDIFF('year', base_date, date_col)` trend multiplier |
| Category imbalance | Use weighted random selection, not uniform MOD |
