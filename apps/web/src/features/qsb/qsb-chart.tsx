"use client"

import { formatNumber } from "@autoresearch/ui/lib/format"
import { useState } from "react"

import { designLabel, referenceName, type QsbChallenge, type QsbDesign } from "@/data/qsb/source"

import { ChartLegend } from "../chart/chart-legend"
import { makeAxis } from "../chart/plot"
import { PlotFrame, useWidth } from "../chart/plot-frame"

const H = 380
const M = { top: 24, right: 28, bottom: 52, left: 76 }

/** Designs no other design beats on both GPU time and cost: least GPU first, cost falling. */
function frontierOf(points: readonly { x: number; y: number }[]) {
  const out: { x: number; y: number }[] = []
  for (const p of points.toSorted((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x))) {
    const last = out.at(-1)
    if (last === undefined || p.y < last.y) out.push(p)
  }
  return out
}

/**
 * A smooth path through points sorted by x, using monotone cubic interpolation
 * (Fritsch–Carlson): it bends gently but never overshoots, so the curve never claims a design
 * cheaper than one that exists.
 */
function smoothPath(points: readonly { x: number; y: number }[]): string {
  const n = points.length
  const first = points[0]
  if (first === undefined) return ""
  if (n < 3)
    return points.map((p, i) => `${i === 0 ? "M" : "L"} ${String(p.x)} ${String(p.y)}`).join(" ")
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (a === undefined || b === undefined) continue
    dx.push(b.x - a.x)
    slope.push((b.y - a.y) / Math.max(1e-9, b.x - a.x))
  }
  const tangent: number[] = [slope[0] ?? 0]
  for (let i = 1; i < n - 1; i++) {
    const s0 = slope[i - 1] ?? 0
    const s1 = slope[i] ?? 0
    tangent.push(s0 * s1 <= 0 ? 0 : (s0 + s1) / 2)
  }
  tangent.push(slope[n - 2] ?? 0)
  for (let i = 0; i < n - 1; i++) {
    const m = slope[i] ?? 0
    if (m === 0) {
      tangent[i] = 0
      tangent[i + 1] = 0
      continue
    }
    const a = (tangent[i] ?? 0) / m
    const b = (tangent[i + 1] ?? 0) / m
    const h = Math.hypot(a, b)
    if (h > 3) {
      tangent[i] = (3 * a * m) / h
      tangent[i + 1] = (3 * b * m) / h
    }
  }
  let d = `M ${String(first.x)} ${String(first.y)}`
  for (let i = 0; i < n - 1; i++) {
    const a = points[i]
    const b = points[i + 1]
    const h = dx[i] ?? 0
    if (a === undefined || b === undefined) continue
    const c1x = a.x + h / 3
    const c1y = a.y + ((tangent[i] ?? 0) * h) / 3
    const c2x = b.x - h / 3
    const c2y = b.y - ((tangent[i + 1] ?? 0) * h) / 3
    d += ` C ${String(c1x)} ${String(c1y)}, ${String(c2x)} ${String(c2y)}, ${String(b.x)} ${String(b.y)}`
  }
  return d
}

interface Placed {
  design: QsbDesign
  x: number
  y: number
}

/**
 * One chart: every judged design that reaches the chosen security level, by the GPU time its
 * spend needs (across) and its total cost (up). Lower is cheaper; the record is ringed.
 */
export function QsbChart({
  challenge,
  threshold,
  record,
  selected,
}: {
  challenge: QsbChallenge
  threshold: number
  record: string | null
  selected: string | null
}) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState<Placed | null>(null)
  const shown = challenge.designs.filter(
    (d) => d.mode === "deep" && d.score.preimage_bits >= threshold,
  )
  const IW = width - M.left - M.right
  const IH = H - M.top - M.bottom
  const hours = shown.map((d) => d.cost.gpu_hours_rtx4090)
  const sats = shown.map((d) => d.score.sats)
  // Shared axes: rounded domains, round ticks, labels exactly at their values.
  const xBase = makeAxis("lin", [0, ...hours], [M.left, M.left + IW], { zero: true })
  const xAxis = { ...xBase, format: (v: number) => `${xBase.format(v)} h` }
  const yBase = makeAxis("lin", sats, [M.top + IH, M.top])
  const yAxis = {
    ...yBase,
    format: (v: number) => `${String(Number((v / 1000).toFixed(3)))}k`,
  }
  const x = xAxis.map
  const y = yAxis.map
  const placed: Placed[] = shown.map((d) => ({
    design: d,
    x: x(d.cost.gpu_hours_rtx4090),
    y: y(d.score.sats),
  }))
  // The estimated frontier, in data units, then drawn smooth in screen units.
  const front = frontierOf(
    shown.filter((d) => d.current).map((d) => ({ x: d.cost.gpu_hours_rtx4090, y: d.score.sats })),
  )
  const historyJudge = shown.find((d) => !d.current)?.judge
  const frontPath = smoothPath(front.map((p) => ({ x: x(p.x), y: y(p.y) })))
  const configA = challenge.configA
  const showConfigA = configA.preimageBits >= threshold

  return (
    <div className="rounded-2xl border border-line p-4 sm:p-6">
      <div className="space-y-2.5">
        <p className="max-w-2xl text-sm text-fg-muted">
          Every judged design with at least {String(threshold)} bits of security. Across: the GPU
          time an honest spend needs. Up: its total cost, the on-chain fee plus that GPU time. Lower
          is cheaper.
        </p>
        <ChartLegend
          items={[
            { mark: "point", color: "var(--ar-accent)", label: "Submitted design" },
            {
              mark: "point",
              color: "var(--ar-heat)",
              label: "Reference design from the security menu",
            },
            { mark: "ring", color: "var(--ar-accent)", label: "Cheapest at this level" },
            ...(historyJudge === undefined
              ? []
              : [
                  {
                    mark: "ring" as const,
                    color: "var(--ar-fg-faint)",
                    label: `Judged under ${historyJudge}, not yet re-run (unranked)`,
                  },
                ]),
            {
              mark: "line",
              color: "var(--ar-accent)",
              label: "Pareto frontier (estimate): least cost for the GPU time",
            },
          ]}
        />
      </div>

      <div ref={ref} className="relative mt-6 w-full">
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${String(width)} ${String(H)}`}
          className="block max-w-full overflow-visible"
          role="img"
          aria-label={`Total cost against GPU time for designs with at least ${String(threshold)} bits`}
        >
          <PlotFrame
            width={width}
            height={H}
            margin={M}
            x={xAxis}
            y={yAxis}
            yTitle="Total cost, sats"
            xTitle="GPU time per spend, RTX 4090-hours"
          />

          {showConfigA ? (
            <g>
              <line
                x1={M.left + IW}
                x2={M.left + IW}
                y1={M.top}
                y2={M.top + IH}
                stroke="var(--ar-heat)"
                strokeDasharray="4 4"
              />
              <text
                x={M.left + IW - 8}
                y={M.top + IH - 8}
                textAnchor="end"
                className="fill-heat text-[11px]"
              >
                The paper&apos;s Config A needs {formatNumber(configA.gpuHours, 1)} h, off this
                scale →
              </text>
            </g>
          ) : null}

          {front.length < 2 ? null : (
            <g pointerEvents="none">
              <path
                d={frontPath}
                fill="none"
                stroke="var(--ar-accent)"
                strokeWidth="2"
                strokeOpacity="0.45"
                strokeLinecap="round"
              />
              <text
                x={x(front.at(-1)?.x ?? 0) + 16}
                y={y(front.at(-1)?.y ?? 0) + 4}
                className="fill-accent text-[11px]"
                opacity="0.8"
              >
                frontier (estimate)
              </text>
            </g>
          )}

          {placed.map(({ design, x: px, y: py }) => {
            const reference = design.kind === "baseline"
            const dim = selected !== null && selected !== design.id
            if (!design.current)
              return (
                <circle
                  key={design.id}
                  cx={px}
                  cy={py}
                  r="4"
                  fill="none"
                  stroke="var(--ar-fg-faint)"
                  strokeWidth="1.25"
                  opacity={dim ? 0.25 : 0.9}
                />
              )
            return (
              <g key={design.id} opacity={dim ? 0.25 : 1}>
                {design.id === record ? (
                  <circle cx={px} cy={py} r="9" fill="none" stroke="var(--ar-accent)" />
                ) : null}
                <circle
                  cx={px}
                  cy={py}
                  r="4.5"
                  fill={reference ? "var(--ar-heat)" : "var(--ar-accent)"}
                />
              </g>
            )
          })}

          {hover === null ? null : (
            <circle
              cx={hover.x}
              cy={hover.y}
              r="11"
              fill="none"
              stroke="var(--ar-fg-faint)"
              pointerEvents="none"
            />
          )}
          <rect
            x={M.left}
            y={M.top}
            width={IW}
            height={IH}
            fill="transparent"
            onPointerMove={(event) => {
              const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
              if (box === undefined) return
              const px = event.clientX - box.left
              const py = event.clientY - box.top
              let near: Placed | null = null
              let dist = Infinity
              for (const item of placed) {
                const d = Math.hypot(item.x - px, item.y - py)
                if (d < dist) {
                  dist = d
                  near = item
                }
              }
              setHover(near !== null && dist < 36 ? near : null)
            }}
            onPointerLeave={() => {
              setHover(null)
            }}
          />
        </svg>

        {hover === null ? null : (
          <div
            className="pointer-events-none absolute z-10 w-72 rounded-xl border border-line-strong bg-surface-strong/95 p-3 text-xs shadow-2xl backdrop-blur"
            style={{
              left: Math.min(width - 296, Math.max(0, hover.x + 16)),
              top: Math.max(0, hover.y - 120),
            }}
          >
            <p className="truncate">{designLabel(hover.design.design)}</p>
            <p className="mt-0.5 text-fg-faint">
              {hover.design.kind === "baseline" ? referenceName(hover.design.id) : hover.design.id}
              {hover.design.current ? "" : ` · ${hover.design.judge}, unranked`}
            </p>
            <dl className="mt-2 grid grid-cols-3 gap-2 font-mono tabular">
              <div>
                <dt className="text-fg-faint">Security</dt>
                <dd>{formatNumber(hover.design.score.preimage_bits, 1)} bits</dd>
              </div>
              <div>
                <dt className="text-fg-faint">GPU</dt>
                <dd>{formatNumber(hover.design.cost.gpu_hours_rtx4090, 2)} h</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Cost</dt>
                <dd>{formatNumber(hover.design.score.sats, 0)}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </div>
  )
}
