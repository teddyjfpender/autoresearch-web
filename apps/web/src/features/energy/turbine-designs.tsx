import { formatNumber } from "@autoresearch/ui/lib/format"

import type { TurbineEntry } from "@/data/turbine/source"

import { TurbineFigure } from "../turbine/turbine-figure"
import { designOf, Kwh, scoredDesigns, shape } from "./turbine-shared"

/**
 * The four best validated designs side by side, each drawn to its specification. The leader
 * turns; the others hold still so the eye goes to the record first.
 */
export function TurbineDesigns({ designs }: { designs: readonly TurbineEntry[] }) {
  const top = scoredDesigns(designs).slice(0, 4)
  return (
    <div>
      <p className="text-sm text-fg-muted">
        The four best validated designs, drawn from their own specifications. Every design and its
        drawing is in the leaderboard.
      </p>
      <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {top.map((entry, i) => (
          <li
            key={entry.id}
            className={
              i === 0
                ? "flex flex-col rounded-2xl border border-accent/30 bg-accent-soft p-4"
                : "flex flex-col rounded-2xl border border-line p-4"
            }
          >
            <TurbineFigure
              design={designOf(entry)}
              view="rotor"
              {...(i === 0 && entry.rpm !== null ? { rpm: entry.rpm.max } : {})}
              className="w-full"
            />
            <p className="mt-3 font-mono text-xs text-fg-faint">
              {String(i + 1).padStart(2, "0")}
              {i === 0 ? <span className="ml-2 text-accent">Record</span> : null}
            </p>
            <p className="mt-1 truncate">{entry.title}</p>
            <p className="mt-0.5 truncate text-xs text-fg-faint">{shape(entry)}</p>
            <p className="mt-auto pt-4">
              <Kwh value={entry.annualKwh} className="text-2xl font-light tracking-tight" />
              <span className="ml-1.5 text-xs text-fg-muted">kWh a year</span>
            </p>
            {entry.runnerMassKg === null ? null : (
              <p className="mt-0.5 text-xs text-fg-faint">
                {formatNumber(entry.runnerMassKg, 2)} kg runner
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}
