import { formatNumber } from "@autoresearch/ui/lib/format"

import type { RoutedPair } from "@/data/ibex/source"

const pct = (a: number | null, b: number | null): number | null =>
  a === null || b === null || a === 0 ? null : ((b - a) / a) * 100

/**
 * The results that went all the way through place-and-route. Each card is one matched pair:
 * baseline and candidate under one flow, clock and seed, both passing every timing, electrical,
 * DRC and equivalence check. Pairs are separate comparisons; they are not multiplied together.
 */
export function IbexRouted({ pairs }: { pairs: readonly RoutedPair[] }) {
  if (pairs.length === 0) return null
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-label">Routed results</h3>
        <p className="text-xs text-fg-faint">
          Placed, routed and extracted · Nangate45 · OpenROAD · one seed each
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {pairs.map((pair) => {
          const cell = pct(pair.baseline.cellUm2, pair.candidate.cellUm2)
          const die = pct(pair.baseline.dieUm2, pair.candidate.dieUm2)
          return (
            <article key={pair.id} className="rounded-2xl border border-line p-4 sm:p-5">
              <p className="text-sm">{pair.title}</p>
              <p className="mt-0.5 text-xs text-fg-faint">
                vs {pair.baselineName} · {pair.components.join(" + ")}
              </p>
              <p className="mt-4 flex items-baseline gap-2">
                <span className="font-display text-4xl text-accent tabular">
                  {cell === null ? "—" : `${formatNumber(cell, 2)}%`}
                </span>
                <span className="text-sm text-fg-muted">cell area</span>
              </p>
              <dl className="mt-4 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <dt className="text-fg-faint">Cell area</dt>
                  <dd className="mt-0.5 font-mono tabular">
                    {formatNumber(pair.baseline.cellUm2 ?? 0, 0)} →{" "}
                    {formatNumber(pair.candidate.cellUm2 ?? 0, 0)} µm²
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-faint">Die area</dt>
                  <dd className="mt-0.5 font-mono tabular">
                    {die === null ? "—" : `${formatNumber(die, 2)}%`}
                  </dd>
                </div>
                <div>
                  <dt className="text-fg-faint">Setup slack at {String(pair.periodNs)} ns</dt>
                  <dd className="mt-0.5 font-mono tabular">
                    {formatNumber(pair.baseline.setupNs ?? 0, 2)} →{" "}
                    {formatNumber(pair.candidate.setupNs ?? 0, 2)} ns
                  </dd>
                </div>
              </dl>
            </article>
          )
        })}
      </div>
      <p className="max-w-3xl text-xs leading-relaxed text-fg-faint">
        Each pair shares one flow, clock and placement seed, and both sides pass setup and hold,
        electrical limits, router and KLayout DRC, and netlist equivalence. One seed at a fixed 4 ns
        clock: no faster clock, multi-seed band or energy result is claimed. The two pairs come from
        different flows, so they are shown side by side, not multiplied.
      </p>
    </section>
  )
}
