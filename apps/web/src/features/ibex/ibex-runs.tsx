import { cn } from "@autoresearch/ui/lib/cn"
import { formatNumber } from "@autoresearch/ui/lib/format"

import { TRACK_LABEL, type IbexRun } from "@/data/ibex/source"

import { cleanError, GateChip, gatesOf } from "./ibex-gates"

const GATE_COLUMNS = "sm:grid-cols-[7.5rem_minmax(0,1fr)_repeat(5,6.5rem)_4.5rem]"

const time = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })

/**
 * Every harness run, newest first, through the gates in order: formal proof, core build, paired
 * synthesis, the ledger, physical design. Nothing is scored before it is proved equivalent, and
 * a run that stops at a gate keeps the reason. This is the pipeline, as it actually ran.
 */
export function IbexRuns({
  runs,
  routed,
}: {
  runs: readonly IbexRun[]
  routed: ReadonlySet<string>
}) {
  const sorted = runs.toSorted((a, b) => b.at.localeCompare(a.at))
  const proved = runs.filter((r) => r.gates.proof === "proved").length
  const measured = runs.filter((r) => r.gates.synthesis === "pass").length
  const recorded = runs.filter((r) => r.recorded).length
  const routedCount = new Set(runs.filter((r) => routed.has(r.id)).map((r) => r.id)).size
  const rejected = runs.filter((r) => r.status === "rejected").length
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-6">
        {(
          [
            ["Runs", runs.length],
            ["Proved equivalent", proved],
            ["Measured", measured],
            ["Recorded", recorded],
            ["Routed", routedCount],
            ["Rejected", rejected],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="bg-bg p-4">
            <dt className="text-xs text-fg-faint">{label}</dt>
            <dd className="mt-1 font-mono text-2xl tabular">{String(value)}</dd>
          </div>
        ))}
      </dl>

      <div className="overflow-hidden rounded-2xl border border-line">
        <div
          className={cn(
            "hidden gap-3 border-b border-line px-4 py-3 sm:grid sm:px-6",
            GATE_COLUMNS,
          )}
          aria-hidden
        >
          <span className="text-label">When (UTC)</span>
          <span className="text-label">Run</span>
          <span className="text-label">Proof</span>
          <span className="text-label">Core build</span>
          <span className="text-label">Synthesis</span>
          <span className="text-label">Ledger</span>
          <span className="text-label">Physical</span>
          <span className="text-right text-label">A × D</span>
        </div>
        <ol>
          {sorted.map((run) => {
            const gates = gatesOf(run, routed)
            const error = cleanError(run.error)
            return (
              <li key={run.runId} className="border-b border-line px-4 py-3 last:border-0 sm:px-6">
                <div className={cn("grid items-center gap-3", GATE_COLUMNS)}>
                  <span className="font-mono text-xs text-fg-faint tabular">{time(run.at)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{run.id}</span>
                    <span className="block truncate text-xs text-fg-faint">
                      {TRACK_LABEL[run.track]} · {run.architecture}
                    </span>
                  </span>
                  {gates.map((gate) => (
                    <span key={gate.key} className="hidden sm:block">
                      <GateChip gate={gate} />
                    </span>
                  ))}
                  <span
                    className={cn(
                      "hidden text-right font-mono text-sm tabular sm:block",
                      run.improvement !== null && run.improvement > 1
                        ? "text-accent"
                        : "text-fg-faint",
                    )}
                  >
                    {run.improvement === null ? "—" : `${formatNumber(run.improvement, 3)}×`}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5 sm:hidden">
                  {gates.map((gate) => (
                    <GateChip key={gate.key} gate={gate} />
                  ))}
                </div>
                {error === null ? null : (
                  <p className="mt-2 font-mono text-[11px] break-words text-heat">{error}</p>
                )}
              </li>
            )
          })}
        </ol>
      </div>
      <p className="max-w-2xl text-xs leading-relaxed text-fg-faint">
        A run proves its RTL equivalent to the pinned Ibex before anything is built or measured.
        Rejected runs keep their reason: a counterexample, a proof that did not close in budget, or
        the harness tightening its own checks. &ldquo;Not recorded&rdquo; means measured and
        eligible, but not yet appended to the ledger; &ldquo;screened&rdquo; is a v2 run measured
        once against the combined leader, not yet ranked. &ldquo;Routed&rdquo; designs went through
        a matched place-and-route pair that passed every check.
      </p>
    </div>
  )
}
