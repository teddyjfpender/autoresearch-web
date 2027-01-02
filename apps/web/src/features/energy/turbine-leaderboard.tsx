"use client"

import { Badge } from "@autoresearch/ui/components/badge"
import { cn } from "@autoresearch/ui/lib/cn"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { ChevronDown } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import type { TurbineEntry } from "@/data/turbine/source"
import { formatDate } from "@/lib/dates"

import { TurbineFigure } from "../turbine/turbine-figure"
import { designOf, scoredDesigns, shape, speed } from "./turbine-shared"

const COLUMNS =
  "grid-cols-[2.25rem_minmax(0,1fr)_6.5rem_1.5rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_7rem_7rem_7rem_1.5rem]"

/** A row's breakout: the design drawn to specification, and its numbers. */
function Breakout({ entry }: { entry: TurbineEntry }) {
  const facts: [string, string][] = [
    ["Machine", shape(entry)],
    ["Speed", speed(entry) ?? "—"],
    [
      "Peak stress",
      entry.maxStressPa === null ? "—" : `${formatNumber(entry.maxStressPa / 1e6, 1)} MPa`,
    ],
    [
      "Tip gap, loaded",
      entry.minClearanceM === null ? "—" : `${formatNumber(entry.minClearanceM * 1000, 2)} mm`,
    ],
    [
      "Against reference",
      entry.comparison === null
        ? "—"
        : `+${formatNumber(entry.comparison.improvement_percent, 1)}% on ${formatNumber(entry.comparison.incumbent_kwh, 1)}`,
    ],
    ["Recorded", entry.submittedAt === null ? "—" : formatDate(entry.submittedAt)],
  ]
  return (
    <div className="grid gap-6 border-t border-line px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_16rem]">
      <figure>
        <figcaption className="text-label">Runner</figcaption>
        <TurbineFigure
          design={designOf(entry)}
          view="rotor"
          {...(entry.rpm === null ? {} : { rpm: entry.rpm.max })}
          className="mt-2 w-full"
        />
      </figure>
      <figure>
        <figcaption className="text-label">Cross-section, to scale</figcaption>
        <TurbineFigure design={designOf(entry)} view="section" className="mt-2 w-full" />
      </figure>
      <dl className="divide-y divide-line text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2">
            <dt className="text-fg-faint">{label}</dt>
            <dd className="truncate text-right font-mono text-xs leading-5 text-fg-muted tabular">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/**
 * The primary leaderboard, in the same form as the circuit missions': one row per validated
 * design, most energy first. A row opens the design's drawings and numbers, and brings it
 * forward on the chart.
 */
export function TurbineLeaderboard({
  designs,
  selected,
  onSelect,
}: {
  designs: readonly TurbineEntry[]
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const rows = scoredDesigns(designs)
  const best = rows[0]?.annualKwh ?? 1
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div
        className={cn("hidden gap-4 border-b border-line px-4 py-3 sm:grid sm:px-6", COLUMNS)}
        aria-hidden
      >
        <span className="text-label">#</span>
        <span className="text-label">Design</span>
        <span className="text-right text-label">Speed</span>
        <span className="text-right text-label">Runner mass</span>
        <span className="text-right text-label">kWh a year</span>
        <span />
      </div>
      <ul>
        {rows.map((entry, index) => {
          const open = selected === entry.id
          const panelId = `design-${entry.id}`
          return (
            <li key={entry.id} className="border-b border-line last:border-0">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => {
                  onSelect(open ? null : entry.id)
                }}
                className={cn(
                  "grid w-full cursor-pointer items-center gap-4 px-4 py-4 text-left transition-colors duration-200 hover:bg-surface/60 sm:px-6",
                  COLUMNS,
                  open && "bg-surface/40",
                )}
              >
                <span className="font-mono text-xs text-fg-faint tabular">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate">{entry.title}</span>
                    {index === 0 ? (
                      <Badge size="sm" tone="accent">
                        Record
                      </Badge>
                    ) : null}
                  </span>
                  <span className="block truncate font-mono text-xs text-fg-faint">
                    {entry.id}
                    {entry.parent === null ? "" : ` · from ${entry.parent}`}
                  </span>
                  <span aria-hidden className="mt-2 block h-1 rounded-full bg-surface">
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        index === 0 ? "bg-accent" : "bg-fg-faint",
                      )}
                      style={{ width: `${(((entry.annualKwh ?? 0) / best) * 100).toFixed(2)}%` }}
                    />
                  </span>
                </span>
                <span className="hidden text-right font-mono text-xs text-fg-muted tabular sm:block">
                  {speed(entry) ?? "—"}
                </span>
                <span className="hidden text-right font-mono text-xs text-fg-muted tabular sm:block">
                  {entry.runnerMassKg === null ? "—" : `${formatNumber(entry.runnerMassKg, 2)} kg`}
                </span>
                <span className="text-right font-mono text-sm text-fg tabular">
                  {formatNumber(entry.annualKwh ?? 0, 1)}
                </span>
                <ChevronDown
                  aria-hidden
                  className={cn(
                    "size-4 justify-self-end text-fg-faint transition-transform duration-500 ease-out-expo",
                    open && "rotate-180 text-fg",
                  )}
                />
              </button>
              <AnimatePresence initial={false}>
                {open ? (
                  <motion.div
                    id={panelId}
                    key="breakout"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <Breakout entry={entry} />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
