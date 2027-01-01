"use client"

import { formatNumber } from "@autoresearch/ui/lib/format"
import { useState } from "react"

import {
  isScored,
  isVerified,
  leaderboard,
  meanVerify,
  score,
  speedupVsPrevious,
  STAGES,
  stageMeans,
  submissionName,
  type StwoEthereumChallenge,
} from "@/data/stwo-ethereum/source"

import { makeAxis } from "../chart/plot"
import { PlotFrame, useWidth } from "../chart/plot-frame"

const H = 380
const M = { top: 28, right: 40, bottom: 80, left: 56 }

/**
 * How the score moved: the 15-block mean of every complete basket, in the order the runs were
 * submitted. Each point carries its change against the run before it. The verified record is in
 * slate; runs from PRs that are not merged are hollow.
 */
export function ProgressChart({ challenge }: { challenge: StwoEthereumChallenge }) {
  const [ref, width] = useWidth()
  const [hover, setHover] = useState<string | null>(null)
  const rounds = challenge.rounds
    .filter(isScored)
    .toSorted((a, b) => a.recordedAt.localeCompare(b.recordedAt))
  const bySubmission = new Map(challenge.submissions.map((s) => [s.id, s]))
  /** "PR #6 · run 2 of 2", or just the submission's name when it reported one run. */
  const tag = (id: string) => {
    const round = rounds.find((r) => r.id === id)
    const submission = round === undefined ? undefined : bySubmission.get(round.submission)
    if (round === undefined || submission === undefined) return ""
    const siblings = rounds.filter((r) => r.submission === round.submission)
    return siblings.length < 2
      ? submissionName(submission)
      : `${submissionName(submission)} · run ${String(siblings.indexOf(round) + 1)} of ${String(siblings.length)}`
  }
  const speedups = speedupVsPrevious(rounds)
  const means = rounds.map((r) => score(r) ?? 0)
  // The record is the fastest verified run; an unmerged PR cannot set it, however fast.
  const best = leaderboard(challenge)[0]
  const unverified = (id: string) => {
    const submission = bySubmission.get(id)
    return submission === undefined || !isVerified(submission)
  }

  const left = M.left
  const right = width - M.right
  const step = rounds.length > 1 ? (right - left - 120) / (rounds.length - 1) : 0
  const xAt = (i: number) => left + 60 + i * step
  const y = makeAxis("lin", means, [H - M.bottom, M.top], { zero: true })
  // The frame wants an x axis; the rounds are categories, so give it ends and no ticks.
  const x = { ...makeAxis("lin", [0, 1], [left, right]), ticks: [] as number[] }
  const points = rounds.map((r, i) => ({
    round: r,
    mean: means[i] ?? 0,
    px: xAt(i),
    py: y.map(means[i] ?? 0),
  }))
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${String(p.px)} ${String(p.py)}`)
    .join(" ")
  const active = points.find((p) => p.round.id === hover)

  return (
    <div className="rounded-2xl border border-line p-4 sm:p-6">
      <div ref={ref} className="relative w-full">
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${String(width)} ${String(H)}`}
          className="block"
          role="img"
          aria-label="Mean ticket-to-root time over 15 blocks for each complete run, in submission order"
        >
          <PlotFrame
            width={width}
            height={H}
            margin={M}
            x={x}
            y={y}
            yTitle="Mean seconds, 15 blocks"
          />
          {best === undefined ? null : (
            <line
              x1={left}
              x2={right}
              y1={y.map(best.mean)}
              y2={y.map(best.mean)}
              stroke="var(--ar-accent)"
              strokeDasharray="3 4"
              strokeOpacity="0.6"
            />
          )}
          <path d={path} fill="none" stroke="var(--ar-fg-faint)" strokeWidth="1.5" />
          {points.map((p) => {
            const record = p.round.id === best?.id
            const pending = unverified(p.round.submission)
            const change = speedups.get(p.round.id) ?? null
            return (
              <g
                key={p.round.id}
                onPointerEnter={() => {
                  setHover(p.round.id)
                }}
                onPointerLeave={() => {
                  setHover(null)
                }}
              >
                <circle cx={p.px} cy={p.py} r="22" fill="transparent" />
                <circle
                  cx={p.px}
                  cy={p.py}
                  r={record ? 7 : 5.5}
                  fill={
                    record ? "var(--ar-accent)" : pending ? "var(--ar-bg)" : "var(--ar-fg-muted)"
                  }
                  stroke={pending ? "var(--ar-fg-muted)" : "var(--ar-bg)"}
                  strokeWidth="2"
                />
                <text
                  x={p.px}
                  y={p.py - 16}
                  textAnchor="middle"
                  className={
                    record
                      ? "fill-accent font-mono text-[13px] tabular"
                      : "fill-fg font-mono text-[13px] tabular"
                  }
                >
                  {formatNumber(p.mean, 2)} s
                  {change === null ? null : (
                    <tspan className={change.ratio >= 1 ? "fill-good" : "fill-heat"} dx="8">
                      {formatNumber(change.ratio, 2)}×
                    </tspan>
                  )}
                </text>
                <text
                  x={p.px}
                  y={H - M.bottom + 22}
                  textAnchor="middle"
                  className="fill-fg text-[12px]"
                >
                  {tag(p.round.id)}
                </text>
                <text
                  x={p.px}
                  y={H - M.bottom + 38}
                  textAnchor="middle"
                  className="fill-fg-muted text-[12px]"
                >
                  {p.round.label}
                  {pending ? " (unverified)" : ""}
                </text>
                <text
                  x={p.px}
                  y={H - M.bottom + 54}
                  textAnchor="middle"
                  className="fill-fg-faint font-mono text-[11px] tabular"
                >
                  {p.round.date}
                  {p.round.commit === null ? "" : ` · ${p.round.commit}`}
                </text>
              </g>
            )
          })}
        </svg>
        {active === undefined
          ? null
          : (() => {
              const stages = stageMeans(active.round)
              const change = speedups.get(active.round.id) ?? null
              return (
                <div
                  className="pointer-events-none absolute z-10 w-64 rounded-xl border border-line-strong bg-surface-strong/95 p-3 text-xs shadow-2xl backdrop-blur"
                  style={{
                    left: Math.min(width - 270, Math.max(0, active.px + 18)),
                    top: Math.max(0, active.py - 40),
                  }}
                >
                  <p>
                    {tag(active.round.id)} · {active.round.label}{" "}
                    <span className="text-fg-faint">
                      · {active.round.authors.map((a) => `@${a.login}`).join(", ")}
                    </span>
                  </p>
                  <dl className="mt-2 space-y-1 font-mono tabular">
                    <div className="flex justify-between gap-4">
                      <dt className="text-fg-faint">Mean, ticket to root</dt>
                      <dd>{formatNumber(active.mean, 2)} s</dd>
                    </div>
                    {stages === null
                      ? null
                      : STAGES.map((stage) => (
                          <div key={stage.key} className="flex justify-between gap-4">
                            <dt className="text-fg-faint">{stage.label}</dt>
                            <dd>{formatNumber(stages[stage.key], 2)} s</dd>
                          </div>
                        ))}
                    <div className="flex justify-between gap-4">
                      <dt className="text-fg-faint">CPU verify (not scored)</dt>
                      <dd>{formatNumber(meanVerify(active.round) ?? 0, 1)} s</dd>
                    </div>
                    {change === null ? null : (
                      <div className="flex justify-between gap-4 border-t border-line pt-1">
                        <dt className="text-fg-faint">vs {change.previous.label}</dt>
                        <dd className={change.ratio >= 1 ? "text-good" : "text-heat"}>
                          {formatNumber(change.ratio, 2)}×
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              )
            })()}
      </div>
    </div>
  )
}
