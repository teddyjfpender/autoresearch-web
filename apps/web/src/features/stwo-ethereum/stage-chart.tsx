"use client"

import { formatNumber } from "@autoresearch/ui/lib/format"
import { useState } from "react"

import {
  accepted,
  formatBlock,
  STAGES,
  stageMeans,
  type EthBlock,
  type Round,
  type Stages,
} from "@/data/stwo-ethereum/source"

import { makeAxis } from "../chart/plot"
import { useWidth } from "../chart/plot-frame"

const ROW = 22
const GAP = 8
const M = { top: 8, right: 64, bottom: 36, left: 112 }

interface Bar {
  key: string
  label: string
  sub: string
  stages: Stages
  total: number
  mean: boolean
}

/**
 * Where a ticket's time goes. One stacked bar per block, fewest guest steps first, and the basket mean
 * on top: execution, admission, proving and publication add up to the ticket-to-root time the
 * challenge scores.
 */
export function StageChart({ round, blocks }: { round: Round; blocks: readonly EthBlock[] }) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState<string | null>(null)
  const means = stageMeans(round)
  if (means === null) return null
  const work = new Map(blocks.map((b) => [b.block, b.guestSteps]))
  const sum = (s: Stages) => s.execution + s.admission + s.proving + s.publication
  const bars: Bar[] = [
    {
      key: "mean",
      label: "Mean of 15",
      sub: "reference",
      stages: means,
      total: sum(means),
      mean: true,
    },
    ...accepted(round)
      .flatMap((b) => (b.stages === undefined ? [] : [{ ...b, stages: b.stages }]))
      .toSorted((a, b) => (work.get(a.block) ?? 0) - (work.get(b.block) ?? 0))
      .map((b) => ({
        key: String(b.block),
        label: formatBlock(b.block),
        sub: `${formatNumber((work.get(b.block) ?? 0) / 1e6, 0)} M steps`,
        stages: b.stages,
        total: b.total,
        mean: false,
      })),
  ]
  const height = M.top + M.bottom + bars.length * (ROW + GAP) + GAP
  const x = makeAxis(
    "lin",
    bars.map((b) => b.total),
    [M.left, width - M.right],
    { zero: true, count: 7 },
  )
  const y = (i: number) => M.top + i * (ROW + GAP) + (i > 0 ? GAP : 0)
  const bottom = height - M.bottom

  return (
    <div className="rounded-2xl border border-line p-4 sm:p-6">
      <div className="space-y-2.5">
        <h3 className="text-sm">
          Where the time went in the {round.label.toLowerCase()}, on one card{" "}
          <span className="text-fg-faint">Later runs did not record this split.</span>
        </h3>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-fg-muted">
          {STAGES.map((stage) => (
            <li key={stage.key} className="inline-flex items-center gap-2" title={stage.hint}>
              <span
                aria-hidden
                className="size-2.5 rounded-sm"
                style={{ background: stage.color }}
              />
              {stage.label}{" "}
              <span className="font-mono text-fg-faint tabular">
                {formatNumber(means[stage.key], 2)} s
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div ref={ref} className="relative mt-6 w-full">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${String(width)} ${String(height)}`}
          className="block"
          role="img"
          aria-label="Ticket-to-root time per block, split into execution, admission, proving and publication"
        >
          {x.ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={x.map(tick)}
                x2={x.map(tick)}
                y1={M.top}
                y2={bottom}
                stroke="var(--ar-line)"
              />
              <text
                x={x.map(tick)}
                y={bottom + 18}
                textAnchor="middle"
                className="fill-fg-faint font-mono text-[11px] tabular"
              >
                {x.format(tick)}
              </text>
            </g>
          ))}
          <text
            x={(M.left + width - M.right) / 2}
            y={height - 4}
            textAnchor="middle"
            className="fill-fg-faint text-[11px]"
          >
            Seconds from ticket to accepted recursive root
          </text>
          {bars.map((bar, i) => {
            let at = 0
            const top = y(i)
            return (
              <g
                key={bar.key}
                opacity={hover !== null && hover !== bar.key ? 0.45 : 1}
                onPointerEnter={() => {
                  setHover(bar.key)
                }}
                onPointerLeave={() => {
                  setHover(null)
                }}
              >
                <rect x={0} y={top - GAP / 2} width={width} height={ROW + GAP} fill="transparent" />
                <text
                  x={M.left - 12}
                  y={top + ROW / 2 - 4}
                  dy="0.32em"
                  textAnchor="end"
                  className={
                    bar.mean ? "fill-fg text-[12px]" : "fill-fg-muted font-mono text-[11px] tabular"
                  }
                >
                  {bar.label}
                </text>
                <text
                  x={M.left - 12}
                  y={top + ROW / 2 + 8}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-fg-faint font-mono text-[10px] tabular"
                >
                  {bar.sub}
                </text>
                {STAGES.map((stage) => {
                  const value = bar.stages[stage.key]
                  const x0 = x.map(at)
                  at += value
                  const w = Math.max(0, x.map(at) - x0)
                  return (
                    <rect
                      key={stage.key}
                      x={x0}
                      y={top}
                      width={w}
                      height={ROW}
                      fill={stage.color}
                      fillOpacity={bar.mean ? 1 : 0.8}
                    >
                      <title>{`${bar.label} · ${stage.label} ${formatNumber(value, 2)} s`}</title>
                    </rect>
                  )
                })}
                <text
                  x={x.map(bar.total) + 8}
                  y={top + ROW / 2}
                  dy="0.32em"
                  className={
                    bar.mean
                      ? "fill-fg font-mono text-[12px] tabular"
                      : "fill-fg-muted font-mono text-[11px] tabular"
                  }
                >
                  {formatNumber(bar.total, 2)}
                </text>
                {bar.mean ? (
                  <line
                    x1={M.left}
                    x2={width - M.right}
                    y1={top + ROW + GAP}
                    y2={top + ROW + GAP}
                    stroke="var(--ar-line-strong)"
                  />
                ) : null}
              </g>
            )
          })}
          <line x1={M.left} x2={M.left} y1={M.top} y2={bottom} stroke="var(--ar-line-strong)" />
        </svg>
        {hover === null
          ? null
          : (() => {
              const bar = bars.find((b) => b.key === hover)
              if (bar === undefined) return null
              const i = bars.indexOf(bar)
              return (
                <div
                  className="pointer-events-none absolute z-10 w-64 rounded-xl border border-line-strong bg-surface-strong/95 p-3 text-xs shadow-2xl backdrop-blur"
                  style={{
                    left: Math.min(width - 270, Math.max(0, x.map(bar.total) + 56)),
                    top: Math.max(0, y(i) - 30),
                  }}
                >
                  <p>
                    {bar.mean ? "Basket mean" : `Block ${bar.label}`}{" "}
                    <span className="text-fg-faint">· {bar.sub}</span>
                  </p>
                  <dl className="mt-2 space-y-1 font-mono tabular">
                    {STAGES.map((stage) => (
                      <div key={stage.key} className="flex justify-between gap-4">
                        <dt className="text-fg-faint">{stage.label}</dt>
                        <dd>
                          {formatNumber(bar.stages[stage.key], 2)} s{" "}
                          <span className="text-fg-faint">
                            {formatNumber((bar.stages[stage.key] / bar.total) * 100, 0)}%
                          </span>
                        </dd>
                      </div>
                    ))}
                    <div className="flex justify-between gap-4 border-t border-line pt-1">
                      <dt className="text-fg-faint">Ticket to root</dt>
                      <dd>{formatNumber(bar.total, 2)} s</dd>
                    </div>
                  </dl>
                </div>
              )
            })()}
      </div>
    </div>
  )
}
