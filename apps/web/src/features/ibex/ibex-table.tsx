"use client"

import { cn } from "@autoresearch/ui/lib/cn"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { ChevronDown } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import { V1_EPOCH, type IbexRun, type IbexTrack } from "@/data/ibex/source"
import { formatDate } from "@/lib/dates"

import { comparableSet, designStatus, GateChip, gatesOf } from "./ibex-gates"

const COLUMNS =
  "grid-cols-[2.25rem_minmax(0,1fr)_5.5rem_1.5rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_6.5rem_6.5rem_5.5rem_6.5rem_1.5rem]"

const pct = (value: number, base: number) => {
  const change = (value / base - 1) * 100
  return `${change > 0 ? "+" : change < 0 ? "−" : "±"}${formatNumber(Math.abs(change), 2)}%`
}

/**
 * The track's designs, best area × delay first, the reference last for comparison. A row opens
 * the run's gates, its slack and the run id that reproduces it.
 */
export function IbexTable({
  runs,
  track,
  titles,
  selected,
  onSelect,
}: {
  runs: readonly IbexRun[]
  track: IbexTrack
  titles: Record<string, string>
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const set = comparableSet(runs, track)
  const candidates = set.candidates.toSorted((a, b) => (b.improvement ?? 0) - (a.improvement ?? 0))
  // v1 runs carry a stock-Ibex identity run as the reference. v2 has none: its reference is the
  // combined leader, read from a candidate run's baseline side.
  const anchor = set.reference ?? undefined
  const reference =
    anchor === undefined || anchor.architecture === "upstream-ibex"
      ? anchor
      : {
          ...anchor,
          id: "combined-leader",
          architecture: "upstream-ibex",
          candidate: anchor.baseline,
          improvement: 1,
        }
  const rows = reference === undefined ? candidates : [...candidates, reference]
  if (rows.length === 0) return null
  const best = Math.max(1, ...candidates.map((r) => r.improvement ?? 0))
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div
        className={cn("hidden gap-4 border-b border-line px-4 py-3 sm:grid sm:px-6", COLUMNS)}
        aria-hidden
      >
        <span className="text-label">#</span>
        <span className="text-label">Design</span>
        <span className="text-right text-label">Area</span>
        <span className="text-right text-label">Delay</span>
        <span className="text-right text-label">A × D</span>
        <span className="text-right text-label">Status</span>
        <span />
      </div>
      <ul>
        {rows.map((row, i) => {
          const isRef = row.architecture === "upstream-ibex"
          const open = selected === row.id
          const status = designStatus(row)
          const area = row.candidate.areaKge
          const delay = row.candidate.delayNs
          const baseArea = row.baseline.areaKge
          const baseDelay = row.baseline.delayNs
          const gain = row.improvement
          return (
            <li key={row.id} className="border-b border-line last:border-0">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => {
                  onSelect(open ? null : row.id)
                }}
                className={cn(
                  "grid w-full cursor-pointer items-center gap-4 px-4 py-4 text-left transition-colors duration-200 hover:bg-surface/60 sm:px-6",
                  COLUMNS,
                  open && "bg-surface/40",
                )}
              >
                <span className="font-mono text-xs text-fg-faint tabular">
                  {isRef ? "ref" : String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <span className={cn("block truncate", isRef && "text-heat")}>
                    {isRef ? row.baselineName : (titles[row.id] ?? row.id)}
                  </span>
                  <span className="block truncate text-xs text-fg-faint">
                    {isRef
                      ? row.epoch === V1_EPOCH
                        ? "lowRISC Ibex, pinned commit"
                        : "the v2 baseline: best v1 ALU and multiplier, combined"
                      : `${row.id} · ${row.architecture}`}
                  </span>
                  {gain === null ? null : (
                    <span aria-hidden className="mt-2 block h-1 rounded-full bg-surface">
                      <span
                        className={cn("block h-full rounded-full", isRef ? "bg-heat" : "bg-accent")}
                        style={{ width: `${String(Math.min(100, (gain / best) * 100))}%` }}
                      />
                    </span>
                  )}
                </span>
                <span className="hidden text-right font-mono text-sm tabular sm:block">
                  {area === null ? "—" : `${formatNumber(area, 2)} kGE`}
                  {area === null || baseArea === null || isRef ? null : (
                    <span className="block text-[11px] text-fg-faint">{pct(area, baseArea)}</span>
                  )}
                </span>
                <span className="hidden text-right font-mono text-sm tabular sm:block">
                  {delay === null ? "—" : `${formatNumber(delay, 4)} ns`}
                  {delay === null || baseDelay === null || isRef ? null : (
                    <span className="block text-[11px] text-fg-faint">{pct(delay, baseDelay)}</span>
                  )}
                </span>
                <span
                  className={cn(
                    "text-right font-mono text-sm tabular",
                    gain !== null && gain > 1 ? "text-accent" : "text-fg-muted",
                  )}
                >
                  {gain === null ? "—" : `${formatNumber(gain, 3)}×`}
                </span>
                <span className="hidden justify-self-end sm:block">
                  <GateChip
                    gate={
                      isRef
                        ? { key: "status", label: "Status", state: "skip", word: "reference" }
                        : { key: "status", label: "Status", state: status.state, word: status.word }
                    }
                  />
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
                    key="gates"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-4 border-t border-line px-4 py-5 sm:px-6">
                      <ol className="flex flex-wrap items-center gap-2">
                        {gatesOf(row).map((gate, g) => (
                          <li
                            key={gate.key}
                            className="inline-flex items-center gap-2 text-xs text-fg-faint"
                          >
                            {g === 0 ? null : <span aria-hidden>→</span>}
                            <span>{gate.label}</span>
                            <GateChip gate={gate} />
                          </li>
                        ))}
                      </ol>
                      <dl className="grid gap-x-8 gap-y-2 text-xs sm:grid-cols-3">
                        <div>
                          <dt className="text-fg-faint">Slack at {String(row.clockNs ?? 4)} ns</dt>
                          <dd className="font-mono tabular">
                            {row.candidate.slackNs === null
                              ? "—"
                              : `${formatNumber(row.candidate.slackNs, 4)} ns`}
                            {row.baseline.slackNs === null || isRef
                              ? null
                              : ` (reference ${formatNumber(row.baseline.slackNs, 4)} ns)`}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-fg-faint">Proof</dt>
                          <dd>{row.proofKind ?? "—"}</dd>
                        </div>
                        <div>
                          <dt className="text-fg-faint">Run</dt>
                          <dd className="font-mono break-all">
                            {row.runId} · {formatDate(row.at)}
                          </dd>
                        </div>
                      </dl>
                      <p className="text-xs text-fg-faint">
                        Mapped synthesis and OpenSTA, pre-route, with baseline and candidate in the
                        same run. Reproduce with{" "}
                        <code className="font-mono text-fg-muted">
                          python3 challenge.py run {row.track} {row.id} --synthesis
                        </code>
                        .
                      </p>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>
      <div className="border-t border-line px-4 py-3 text-xs text-fg-faint sm:px-6">
        Best area × delay first; each design&apos;s latest run under one synthesis flow. Percentages
        are against the reference synthesised in the same run.
      </div>
    </div>
  )
}
