import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    // Return filter options matching the FilterOption[] shape from filter-bar.tsx
    // Customize: query distinct values from your GOLD dimension tables
    return Response.json([
      // { key: "region", label: "Regions", options: [{ value: "US", label: "United States" }] },
    ])
  } catch (e) {
    console.error("[filters]", e)
    return Response.json({ error: e instanceof Error ? e.message : "Failed" }, { status: 500 })
  }
}
