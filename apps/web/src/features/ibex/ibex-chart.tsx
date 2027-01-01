"use client"

import { formatNumber } from "@autoresearch/ui/lib/format"
import { useId, useState } from "react"

import { V1_EPOCH, type IbexRun, type IbexTrack } from "@/data/ibex/source"

import { ChartLegend } from "../chart/chart-legend"
import { makeAxis, nearest } from "../chart/plot"
import { PlotFrame, useWidth } from "../chart/plot-frame"
import { comparableSet } from "./ibex-gates"

/** Area × delay improvement factors to draw as guide curves, when they cross the plot. */
const GUIDES = [0.98, 1, 1.01, 1.02, 1.03, 1.04, 1.05, 1.06, 1.08, 1.1, 1.15, 1.2]

interface Placed {
  key: string
  run: IbexRun | null
  label: string
  area: number
  delay: number
  slack: number | null
  improvement: number
  baseline: boolean
  recorded: boolean
  px: number
  py: number
}

/**
 * The Pareto plane of one track: mapped area across, critical-path proxy up, the Ibex reference
 * in grey and each measured candidate in slate (filled once recorded in the ledger, ringed while
 * only measured). Grey curves are equal area × delay, so a point under a curve beats that factor.
 * Lower-left is better on both axes.
 */
export function IbexChart({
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
  const [ref, width] = useWidth()
  const clipId = useId()
  const [hover, setHover] = useState<Placed | null>(null)
  const { reference, candidates, otherFlow } = comparableSet(runs, track)
  const baseArea = reference?.baseline.areaKge ?? null
  const baseDelay = reference?.baseline.delayNs ?? null
  if (reference === null || baseArea === null || baseDelay === null)
    return (
      <div ref={ref} className="rounded-2xl border border-line p-6 sm:p-8">
        <p className="max-w-xl text-sm leading-relaxed text-fg-muted">
          No run in this track has passed proof, core build and paired synthesis yet, so there is
          nothing to place on the area–delay plane. The runs tab shows where each attempt stopped.
        </p>
      </div>
    )

  const narrow = width < 560
  const height = narrow ? 320 : 420
  const margin = { top: 24, right: narrow ? 20 : 36, bottom: 50, left: narrow ? 70 : 74 }
  const areas = [baseArea, ...candidates.map((r) => r.candidate.areaKge ?? baseArea)]
  const delays = [baseDelay, ...candidates.map((r) => r.candidate.delayNs ?? baseDelay)]
  const x = makeAxis("lin", areas, [margin.left, width - margin.right], { count: narrow ? 4 : 5 })
  const y = makeAxis("lin", delays, [height - margin.bottom, margin.top], { count: 5 })
  const [x0, x1] = x.domain
  const [y0, y1] = y.domain
  const product = baseArea * baseDelay

  const points: Placed[] = [
    {
      key: "baseline",
      run: reference,
      label: "Ibex reference",
      area: baseArea,
      delay: baseDelay,
      slack: reference.baseline.slackNs,
      improvement: 1,
      baseline: true,
      recorded: true,
      px: x.map(baseArea),
      py: y.map(baseDelay),
    },
    ...candidates.map((r): Placed => {
      const area = r.candidate.areaKge ?? baseArea
      const delay = r.candidate.delayNs ?? baseDelay
      return {
        key: r.id,
        run: r,
        label: r.id,
        area,
        delay,
        slack: r.candidate.slackNs,
        improvement: r.improvement ?? 1,
        baseline: false,
        recorded: r.recorded,
        px: x.map(area),
        py: y.map(delay),
      }
    }),
  ]

  // Equal area × delay curves that cross the visible window, each labelled where it leaves it.
  const guides = GUIDES.map((factor) => {
    const p = product / factor
    const steps = 48
    const pts: string[] = []
    for (let i = 0; i <= steps; i += 1) {
      const a = x0 + ((x1 - x0) * i) / steps
      pts.push(`${x.map(a).toFixed(1)},${y.map(p / a).toFixed(1)}`)
    }
    // Where the curve leaves the window: the right edge if it is still inside there, else the
    // bottom edge.
    const atRight = p / x1
    const exit =
      atRight >= y0 && atRight <= y1
        ? { px: x.map(x1), py: y.map(atRight) }
        : p / y0 >= x0 && p / y0 <= x1
          ? { px: x.map(p / y0), py: y.map(y0) }
          : null
    const visible = exit !== null || (p / x0 >= y0 && p / x0 <= y1)
    return { factor, path: `M ${pts.join(" L ")}`, exit, visible }
  }).filter((g) => g.visible)
  const labelled: typeof guides = []
  for (const g of guides) {
    if (g.exit === null) continue
    const exit = g.exit
    if (
      labelled.every(
        (o) => o.exit === null || Math.hypot(o.exit.px - exit.px, o.exit.py - exit.py) > 22,
      )
    )
      labelled.push(g)
  }

  const refName = reference.baselineName
  const v1 = reference.epoch === V1_EPOCH
  const refLabel = v1 ? "Ibex reference (lowRISC, pinned)" : `${refName} (the v2 baseline)`
  const refNote = v1
    ? "lowRISC Ibex, pinned commit"
    : "the best v1 ALU and multiplier, combined: what v2 designs must beat"
  const right = width - margin.right
  const bottom = height - margin.bottom
  const active = hover ?? points.find((p) => p.key === selected) ?? null

  return (
    <div className="rounded-2xl border border-line p-4 sm:p-6">
      <div className="space-y-2.5">
        <p className="max-w-2xl text-sm text-fg-muted">
          Each design synthesised next to the reference in the same run. Across: mapped area of the
          whole core. Up: its critical-path proxy. Lower and further left is better on both; the
          grey curves mark equal area × delay, so a point below the 1.02× curve is at least 2%
          better overall.
        </p>
        <ChartLegend
          items={[
            { mark: "point", color: "var(--ar-heat)", label: refLabel },
            {
              mark: "point",
              color: "var(--ar-accent)",
              label: "Candidate, recorded in the ledger",
            },
            {
              mark: "ring",
              color: "var(--ar-accent)",
              label: "Candidate, measured, not yet recorded",
            },
            { mark: "dash", color: "var(--ar-line-strong)", label: "Equal area × delay" },
          ]}
        />
        {otherFlow === 0 ? null : (
          <p className="text-xs text-fg-faint">
            {String(otherFlow)} {otherFlow === 1 ? "run" : "runs"} measured under a different
            synthesis flow {otherFlow === 1 ? "is" : "are"} not placed here: absolute area and delay
            only compare within one flow. Each run&apos;s own ratio stays in the runs tab.
          </p>
        )}
      </div>

      <div ref={ref} className="relative mt-6 w-full">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${String(width)} ${String(height)}`}
          className="block max-w-full"
          role="img"
          aria-label={`Area against critical-path proxy for the ${track} track`}
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={margin.left}
                y={margin.top}
                width={right - margin.left}
                height={bottom - margin.top}
              />
            </clipPath>
          </defs>
          <PlotFrame
            width={width}
            height={height}
            margin={margin}
            x={x}
            y={y}
            xGrid
            xTitle="Mapped area of the whole core, kGE (Nangate45)"
            yTitle="Critical-path proxy, ns"
          />
          <g clipPath={`url(#${clipId})`} pointerEvents="none">
            {guides.map((g) => (
              <path
                key={`g${String(g.factor)}`}
                d={g.path}
                fill="none"
                stroke="var(--ar-line-strong)"
                strokeWidth={g.factor === 1 ? 1.25 : 1}
                strokeDasharray={g.factor === 1 ? undefined : "3 4"}
              />
            ))}
          </g>
          {labelled.map((g) => {
            const exit = g.exit
            if (exit === null) return null
            const atRightEdge = Math.abs(exit.px - right) < 1
            return (
              <text
                key={`l${String(g.factor)}`}
                x={atRightEdge ? right - 4 : exit.px + 4}
                y={atRightEdge ? exit.py - 5 : bottom - 6}
                textAnchor={atRightEdge ? "end" : "start"}
                className="fill-fg-faint font-mono text-[10px] tabular"
                pointerEvents="none"
              >
                {g.factor === 1 ? "×1.00" : `×${formatNumber(g.factor, 2)}`}
              </text>
            )
          })}
          <text
            x={margin.left + 10}
            y={bottom - 10}
            className="fill-fg-faint text-[11px]"
            pointerEvents="none"
          >
            ↙ better
          </text>

          {points.map((p) => {
            const isActive = active?.key === p.key
            const dim = selected !== null && selected !== p.key && !p.baseline
            const color = p.baseline ? "var(--ar-heat)" : "var(--ar-accent)"
            const labelRight = p.px < right - 120
            return (
              <g key={p.key} opacity={dim ? 0.3 : 1}>
                {isActive ? (
                  <circle cx={p.px} cy={p.py} r="11" fill="none" stroke="var(--ar-fg-faint)" />
                ) : null}
                {p.recorded ? (
                  <circle cx={p.px} cy={p.py} r="5.5" fill={color} />
                ) : (
                  <circle
                    cx={p.px}
                    cy={p.py}
                    r="5"
                    fill="var(--ar-bg)"
                    stroke={color}
                    strokeWidth="2"
                  />
                )}
                <text
                  x={labelRight ? p.px + 11 : p.px - 11}
                  y={p.py}
                  dy="0.32em"
                  textAnchor={labelRight ? "start" : "end"}
                  className={
                    p.baseline ? "fill-heat text-[11px]" : "fill-fg-muted font-mono text-[11px]"
                  }
                >
                  {p.label}
                </text>
              </g>
            )
          })}

          <rect
            x={margin.left}
            y={margin.top}
            width={right - margin.left}
            height={bottom - margin.top}
            fill="transparent"
            className="cursor-pointer"
            onPointerMove={(event) => {
              const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
              if (box === undefined) return
              setHover(nearest(points, event.clientX - box.left, event.clientY - box.top))
            }}
            onPointerLeave={() => {
              setHover(null)
            }}
            onClick={() => {
              if (hover !== null && !hover.baseline)
                onSelect(selected === hover.key ? null : hover.key)
            }}
          />
        </svg>

        {active === null ? null : (
          <div
            className="pointer-events-none absolute z-10 w-64 rounded-xl border border-line-strong bg-surface-strong/95 p-3 text-xs shadow-2xl backdrop-blur"
            style={{
              left: Math.min(width - 272, Math.max(0, active.px + 16)),
              top: Math.max(0, active.py - 128),
            }}
          >
            <p className="truncate">
              {active.baseline ? refName : (titles[active.key] ?? active.key)}
            </p>
            <p className="mt-0.5 text-fg-faint">
              {active.baseline
                ? refNote
                : `${active.key} · ${active.recorded ? "recorded" : "measured, not yet recorded"}`}
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-2 font-mono tabular">
              <div>
                <dt className="text-fg-faint">Area</dt>
                <dd>{formatNumber(active.area, 2)} kGE</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Delay</dt>
                <dd>{formatNumber(active.delay, 4)} ns</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Slack at 4 ns</dt>
                <dd>{active.slack === null ? "—" : `${formatNumber(active.slack, 4)} ns`}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Area × delay</dt>
                <dd className={active.improvement > 1 ? "text-accent" : undefined}>
                  {formatNumber(active.improvement, 3)}×
                </dd>
              </div>
            </dl>
            {active.run === null ? null : (
              <p className="mt-2 truncate font-mono text-[10px] text-fg-faint">
                {active.run.runId}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
