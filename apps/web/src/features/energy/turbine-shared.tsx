import { cn } from "@autoresearch/ui/lib/cn"
import { formatNumber } from "@autoresearch/ui/lib/format"

import type { TurbineEntry } from "@/data/turbine/source"

import type { TurbineDesign } from "../turbine/design"

export const designOf = (entry: TurbineEntry) => entry.design as TurbineDesign

/** Admitted designs with a score, best first: the only ones the boards rank. */
export function scoredDesigns(designs: readonly TurbineEntry[]): TurbineEntry[] {
  return designs
    .filter((item) => item.status === "admitted" && item.annualKwh !== null)
    .toSorted((a, b) => (b.annualKwh ?? 0) - (a.annualKwh ?? 0))
}

/** One line on the machine's shape, e.g. "Ø180 mm · hub 0.50 · 1 row · 4 blades". */
export function shape(entry: TurbineEntry): string {
  const d = designOf(entry)
  return [
    `Ø${formatNumber(d.runner_diameter_m * 1000, 0)} mm`,
    `hub ${formatNumber(d.hub_ratio, 2)}`,
    `${String(d.rows.length)} ${d.rows.length === 1 ? "row" : "rows"}`,
    `${d.rows.map((row) => String(row.blade_count)).join(" + ")} blades`,
  ].join(" · ")
}

export function speed(entry: TurbineEntry): string | null {
  if (entry.rpm === null) return null
  return entry.rpm.min === entry.rpm.max
    ? `${formatNumber(entry.rpm.max, 0)} rpm`
    : `${formatNumber(entry.rpm.min, 0)}–${formatNumber(entry.rpm.max, 0)} rpm`
}

export function Kwh({ value, className }: { value: number | null; className?: string }) {
  return (
    <span className={cn("tabular", value === null ? "text-fg-faint" : "text-accent", className)}>
      {value === null ? "—" : formatNumber(value, 1)}
    </span>
  )
}
