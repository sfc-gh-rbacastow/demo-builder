"use client"
import { useQuery, keepPreviousData } from "@tanstack/react-query"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts"
import { CHART_COLORS } from "@/lib/constants"
import { Skeleton } from "@/components/ui/skeleton"

export function DashboardTab() {
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => fetch("/api/dashboard").then(r => r.json()),
    placeholderData: keepPreviousData,
  })

  if (isLoading && !data) return <LoadingSkeleton />
  if (!data || data.error) return <div className="text-destructive p-8">Failed to load: {data?.error}</div>

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto">
      {/* KPI Row — customize per customer */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {data.kpis?.map((kpi: { label: string; value: string }, i: number) => (
          <Card key={i}>
            <CardContent className="pt-4 pb-3 px-4">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{kpi.label}</p>
              <p className="text-xl font-bold mt-1 tracking-tight">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Example chart — customize per customer */}
      {data.chartData && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold">Overview</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data.chartData}>
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="value" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="grid grid-cols-4 gap-3">{[1, 2, 3, 4].map(i => <div key={i} className="h-20 bg-muted rounded-lg" />)}</div>
      <div className="h-72 bg-muted rounded-lg" />
    </div>
  )
}
