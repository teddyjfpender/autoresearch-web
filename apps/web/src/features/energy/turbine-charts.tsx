"use client"

import { SegmentedControl } from "@autoresearch/ui/components/segmented-control"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { useEffect, useRef, useState } from "react"

import type { TurbineEntry } from "@/data/turbine/source"
import { formatDate } from "@/lib/dates"

import { ChartLegend } from "../chart/chart-legend"
import { designOf, scoredDesigns } from "./turbine-shared"

type Mode = "history" | "frontier"

const H = 440
const M = { top: 24, right: 24, bottom: 52, left: 64 }
const IH = H - M.top - M.bottom

const DESCRIPTIONS: Record<Mode, string> = {
  history: "Each dot is a validated design, by the date it was recorded. Higher is better.",
  frontier:
    "Energy against runner mass. Designs on the line make the most energy for their weight; up and to the left is better.",
}

/** Round a range out to tidy tick steps. */
function ticks(lo: number, hi: number, count = 5): number[] {
  const step = 10 ** Math.floor(Math.log10((hi - lo) / count))
  const nice =
    [1, 2, 2.5, 5, 10].map((m) => m * step).find((s) => (hi - lo) / s <= count) ?? step * 10
  const out: number[] = []
  for (let v = Math.ceil(lo / nice) * nice; v <= hi + 1e-9; v += nice) out.push(v)
  return out
}

/**
 * The turbine leaderboard's chart, in the same form as the circuit missions': progress over time,
 * and the energy-for-mass frontier.
 */
export function TurbineCharts({
  designs,
  selected,
}: {
  designs: readonly TurbineEntry[]
  /** The design opened in the leaderboard, brought forward here. */
  selected: string | null
}) {
  const [mode, setMode] = useState<Mode>("history")
  const [hover, setHover] = useState<{
    item: TurbineEntry
    x: number
    y: number
    ring: boolean
  } | null>(null)
  // Measure the card, as the circuit chart does, so type and height stay fixed at every width.
  const ref = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(960)
  useEffect(() => {
    const node = ref.current
    if (node === null) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setW(Math.max(320, Math.round(entry.contentRect.width)))
    })
    observer.observe(node)
    return () => {
      observer.disconnect()
    }
  }, [])
  const IW = W - M.left - M.right
  const scored = scoredDesigns(designs).filter((item) => item.submittedAt !== null)
  const yMax = Math.max(...scored.map((item) => item.annualKwh ?? 0)) * 1.12
  const y = (kwh: number) => M.top + IH - (kwh / yMax) * IH
  const yTicks = ticks(0, yMax)

  // Over time: dots by date, and the best so far as a rising step line.
  const times = scored.map((item) => Date.parse(item.submittedAt ?? ""))
  const t0 = Math.min(...times)
  const t1 = Math.max(...times)
  const span = Math.max(3_600_000, t1 - t0)
  const tx = (t: number) => M.left + ((t - t0 + span * 0.05) / (span * 1.1)) * IW
  const byTime = scored.toSorted(
    (a, b) => Date.parse(a.submittedAt ?? "") - Date.parse(b.submittedAt ?? ""),
  )
  let bestSoFar = 0
  let step = ""
  for (const item of byTime) {
    const kwh = item.annualKwh ?? 0
    const x = tx(Date.parse(item.submittedAt ?? ""))
    if (kwh > bestSoFar) {
      step +=
        step === "" ? `M ${String(x)} ${String(y(kwh))}` : ` H ${String(x)} V ${String(y(kwh))}`
      bestSoFar = kwh
    }
  }
  step += ` H ${String(M.left + IW)}`

  // Frontier: energy against mass; a design is on it if nothing lighter makes more energy.
  const withMass = scored.filter((item) => item.runnerMassKg !== null)
  const mMax = Math.max(...withMass.map((item) => item.runnerMassKg ?? 0)) * 1.15
  const mx = (kg: number) => M.left + (kg / mMax) * IW
  const front = withMass
    .filter(
      (a) =>
        !withMass.some(
          (b) =>
            b !== a &&
            (b.runnerMassKg ?? 0) <= (a.runnerMassKg ?? 0) &&
            (b.annualKwh ?? 0) >= (a.annualKwh ?? 0) &&
            ((b.runnerMassKg ?? 0) < (a.runnerMassKg ?? 0) ||
              (b.annualKwh ?? 0) > (a.annualKwh ?? 0)),
        ),
    )
    .toSorted((a, b) => (a.runnerMassKg ?? 0) - (b.runnerMassKg ?? 0))

  const points =
    mode === "history"
      ? scored.map((item) => ({
          item,
          x: tx(Date.parse(item.submittedAt ?? "")),
          y: y(item.annualKwh ?? 0),
          ring: false,
        }))
      : withMass.map((item) => ({
          item,
          x: mx(item.runnerMassKg ?? 0),
          y: y(item.annualKwh ?? 0),
          ring: front.includes(item),
        }))

  const xTicks =
    mode === "history"
      ? [...new Set(byTime.map((item) => formatDate(item.submittedAt ?? "")))].map((label) => ({
          label,
          x: tx(
            Date.parse(
              byTime.find((item) => formatDate(item.submittedAt ?? "") === label)?.submittedAt ??
                "",
            ),
          ),
        }))
      : ticks(0, mMax).map((kg) => ({ label: `${formatNumber(kg, 2)} kg`, x: mx(kg) }))

  return (
    <div className="rounded-2xl border border-line p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2.5">
          <p className="max-w-2xl text-sm text-fg-muted">{DESCRIPTIONS[mode]}</p>
          <ChartLegend
            items={
              mode === "history"
                ? [
                    { mark: "line", color: "var(--ar-accent)", label: "Best so far" },
                    { mark: "dot", color: "var(--ar-fg-faint)", label: "Validated design" },
                  ]
                : [
                    { mark: "ring", color: "var(--ar-accent)", label: "On the frontier" },
                    { mark: "dot", color: "var(--ar-fg-faint)", label: "Validated design" },
                  ]
            }
          />
        </div>
        <SegmentedControl
          aria-label="Chart"
          size="sm"
          value={mode}
          onValueChange={(next) => {
            setHover(null)
            setMode(next)
          }}
          options={[
            { value: "history", label: "Over time" },
            { value: "frontier", label: "Frontier" },
          ]}
        />
      </div>
      <div ref={ref} className="relative mt-6 w-full">
        <svg
          width={W}
          height={H}
          viewBox={`0 0 ${String(W)} ${String(H)}`}
          className="block max-w-full overflow-visible"
          role="img"
          aria-label={
            mode === "history"
              ? "Annual energy of validated designs over time"
              : "Annual energy against runner mass"
          }
        >
          {yTicks.map((tick) => (
            <g key={tick} transform={`translate(0 ${String(y(tick))})`}>
              <line x1={M.left} x2={M.left + IW} stroke="var(--ar-line)" />
              <text
                x={M.left - 10}
                dy="0.32em"
                textAnchor="end"
                className="fill-fg-faint font-mono text-[11px]"
              >
                {formatNumber(tick, 0)}
              </text>
            </g>
          ))}
          <text
            transform={`translate(16 ${String(M.top + IH / 2)}) rotate(-90)`}
            textAnchor="middle"
            className="fill-fg-faint text-[11px]"
          >
            Modeled net DC, kWh a year
          </text>
          {xTicks.map((tick) => (
            <text
              key={tick.label}
              x={tick.x}
              y={M.top + IH + 22}
              textAnchor="middle"
              className="fill-fg-faint font-mono text-[11px]"
            >
              {tick.label}
            </text>
          ))}
          <text
            x={M.left + IW / 2}
            y={H - 6}
            textAnchor="middle"
            className="fill-fg-faint text-[11px]"
          >
            {mode === "history" ? "Date recorded" : "Solid runner mass"}
          </text>

          {mode === "history" ? (
            <path d={step} fill="none" stroke="var(--ar-accent)" strokeWidth="2" />
          ) : (
            <polyline
              points={front
                .map(
                  (item) =>
                    `${String(mx(item.runnerMassKg ?? 0))},${String(y(item.annualKwh ?? 0))}`,
                )
                .join(" ")}
              fill="none"
              stroke="var(--ar-accent)"
              strokeWidth="1.5"
            />
          )}
          {points.map((point) => (
            <g key={point.item.id} transform={`translate(${String(point.x)} ${String(point.y)})`}>
              {point.ring ? (
                <circle r="8" fill="none" stroke="var(--ar-accent)" strokeWidth="1.5" />
              ) : null}
              {point.item.id === selected ? <circle r="11" fill="var(--ar-accent-soft)" /> : null}
              <circle
                r="4"
                fill={
                  point.item.annualKwh === (scored[0]?.annualKwh ?? -1)
                    ? "var(--ar-accent)"
                    : "var(--ar-fg-faint)"
                }
              />
            </g>
          ))}
          {hover === null ? null : (
            <circle
              cx={hover.x}
              cy={hover.y}
              r={8}
              fill="none"
              stroke="var(--ar-accent)"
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
              let near: (typeof points)[number] | null = null
              let dist = Infinity
              for (const point of points) {
                const d = Math.hypot(point.x - px, point.y - py)
                if (d < dist) {
                  dist = d
                  near = point
                }
              }
              setHover(near !== null && dist < 48 ? near : null)
            }}
            onPointerLeave={() => {
              setHover(null)
            }}
          />
        </svg>
        {hover === null ? null : (
          <div
            className="pointer-events-none absolute z-10 w-60 rounded-xl border border-line-strong bg-surface-strong/95 p-3 text-xs shadow-2xl backdrop-blur"
            style={{
              left: Math.min(W - 248, Math.max(0, hover.x + 16)),
              top: Math.max(0, hover.y - 110),
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">{hover.item.title}</span>
              {hover.item.annualKwh === (scored[0]?.annualKwh ?? -1) ? (
                <span className="shrink-0 text-fg-faint">record</span>
              ) : hover.ring ? (
                <span className="shrink-0 text-fg-faint">on the frontier</span>
              ) : null}
            </div>
            <p className="mt-1 truncate font-mono text-fg-muted">{hover.item.id}</p>
            <dl className="mt-2 grid grid-cols-3 gap-2 font-mono tabular">
              <div>
                <dt className="text-fg-faint">kWh/yr</dt>
                <dd>{formatNumber(hover.item.annualKwh ?? 0, 1)}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Mass</dt>
                <dd>
                  {hover.item.runnerMassKg === null
                    ? "—"
                    : `${formatNumber(hover.item.runnerMassKg, 2)} kg`}
                </dd>
              </div>
              <div>
                <dt className="text-fg-faint">Blades</dt>
                <dd>
                  {designOf(hover.item)
                    .rows.map((row) => String(row.blade_count))
                    .join("+")}
                </dd>
              </div>
            </dl>
            {hover.item.submittedAt === null ? null : (
              <p className="mt-2 text-fg-faint">{formatDate(hover.item.submittedAt)}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
