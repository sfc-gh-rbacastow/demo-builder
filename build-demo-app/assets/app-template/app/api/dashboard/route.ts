import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const kpis = await querySnowflake(`
      -- Replace with your GOLD table queries
      SELECT 'Total Revenue' AS label, '$0' AS value
      FROM <DB>.<SCHEMA>.<TABLE>
      LIMIT 1
    `)

    return Response.json({ kpis, chartData: [] })
  } catch (e) {
    console.error("[dashboard]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
