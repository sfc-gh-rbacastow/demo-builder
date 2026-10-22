"use client"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Filter } from "lucide-react"

export interface FilterState {
  [key: string]: string
}

interface FilterOption {
  key: string
  label: string
  options: { value: string; label: string }[]
}

interface FilterBarProps {
  value: FilterState
  onChange: (f: FilterState) => void
  show?: string[]
}

export function useFilters(keys: string[] = []) {
  const [filters, setFilters] = useState<FilterState>(
    Object.fromEntries(keys.map(k => [k, ""]))
  )
  const hasFilter = Object.values(filters).some(Boolean)
  return { filters, setFilters, hasFilter }
}

export function FilterBar({ value, onChange, show }: FilterBarProps) {
  const { data } = useQuery<FilterOption[]>({
    queryKey: ["filter-options"],
    queryFn: () => fetch("/api/filters").then(r => r.json()),
    staleTime: 60000,
  })

  if (!data) return null
  const visible = show ? data.filter(f => show.includes(f.key)) : data

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Filter size={14} className="text-muted-foreground shrink-0" />
      {visible.map(f => (
        <select
          key={f.key}
          value={value[f.key] || ""}
          onChange={e => onChange({ ...value, [f.key]: e.target.value })}
          className="px-2.5 py-1.5 border rounded-md bg-card text-sm"
        >
          <option value="">All {f.label}</option>
          {f.options.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      ))}
      {Object.values(value).some(Boolean) && (
        <button
          onClick={() => onChange(Object.fromEntries(Object.keys(value).map(k => [k, ""])))}
          className="text-xs text-muted-foreground hover:text-foreground underline"
        >
          Clear
        </button>
      )}
    </div>
  )
}
