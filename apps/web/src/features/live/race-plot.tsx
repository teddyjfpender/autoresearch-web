import type { ReactNode } from "react"

import type { Spread } from "@/lib/stack-manifest"
import { ticks } from "./history"
import { highOf, lowOf } from "./race-data"

export interface PlotLine {
  key: string
  /** Ours, the baseline, another implementation, or one workload among the others. */
  kind: "now" | "original" | "peer" | "each"
  values: readonly (Spread | null)[]
  hot?: boolean
}

/** The steps of a scale that multiplies. */
const powers = (from: number, to: number) =>
  Array.from({ length: Math.floor(Math.log10(to)) - Math.round(Math.log10(from)) + 1 }, (_, at) =>
    Number((from * 10 ** at).toPrecision(1)),
  )

/**
 * Lines with the spread around them, one equal step for each run. Without `joined` every step is a
 * workload of one run, so its points and their spread stand alone.
 */
export function RacePlot({
  title,
  facts,
  legend,
  beside,
  lines,
  marks,
  point,
  onPoint,
  nameOf,
  tick,
  top: least = 0,
  joined = true,
  ring,
}: {
  title: string
  /** What the title does not say: which way is better, and the machine. */
  facts: string
  legend: ReactNode
  beside?: ReactNode
  lines: readonly PlotLine[]
  /** What the chosen point is the middle of, for each side. */
  marks: readonly { kind: "now" | "original"; values: readonly number[] }[]
  point: number
  onPoint: (point: number) => void
  nameOf: (point: number) => string
  tick: (value: number) => string
  /** The scale reaches at least here, so that two charts can share one. */
  top?: number
  joined?: boolean
  /** True for a point that repeats the one before it. */
  ring?: (point: number) => boolean
}) {
  const steps = lines[0]?.values.length ?? 0
  const spreads = lines.flatMap(({ values }) => values.filter((value) => value !== null))
  const top =
    Math.max(least, ...spreads.map(highOf), ...marks.flatMap(({ values }) => values)) * 1.08
  const bottom = joined ? 0 : 10 ** Math.floor(Math.log10(Math.min(...spreads.map(lowOf))))
  const x = (at: number) => ((at + 0.5) / steps) * 100
  const y = (value: number) =>
    100 - (joined ? value / top : Math.log(value / bottom) / Math.log(top / bottom)) * 100
  const spot = (at: number, value: number) => `${x(at).toFixed(2)} ${y(value).toFixed(2)}`
  const path = (values: PlotLine["values"]) =>
    values
      .flatMap((value, at) => (value === null ? [] : [spot(at, value[0] ?? 0)]))
      .map((place, index) => `${index === 0 ? "M" : "L"}${place}`)
      .join("")
  const band = (values: PlotLine["values"]) => {
    const has = values.flatMap((value, at) => (value === null ? [] : [{ value, at }]))
    if (!joined)
      return has
        .map(({ value, at }) => `M${spot(at, lowOf(value))}L${spot(at, highOf(value))}`)
        .join("")
    const upper = has.map(({ value, at }) => spot(at, highOf(value)))
    const lower = has.map(({ value, at }) => spot(at, lowOf(value))).toReversed()
    return `M${[...upper, ...lower].join("L")}Z`
  }
  const wide = lines.filter(({ kind, values }) => kind !== "each" && (values[0]?.length ?? 0) > 1)
  const dotted = lines.filter(({ kind }) => kind !== "each")
  /** Up to seven runs are all named. Of more, the chosen one is, and the ends where there is room. */
  const named = Array.from({ length: steps }, (_, at) => at).filter((at) =>
    steps <= 7
      ? joined
      : at === point ||
        ((joined || steps > 20) &&
          (at === 0 || at === steps - 1) &&
          Math.abs(at - point) > steps / 4),
  )
  return (
    <figure className="series" data-race>
      <figcaption>
        <div>
          {title} <em>{facts}</em>
        </div>
        <div>{legend}</div>
      </figcaption>
      <div className="race-body">
        <div
          className="time-chart"
          data-history
          data-joined={joined ? "" : undefined}
          data-many={steps > 12 ? "" : undefined}
        >
          <div className="plot">
            {(joined ? ticks(top) : powers(bottom, top)).map((value, index) => (
              <span
                key={value}
                style={{ top: `${String(y(value))}%` }}
                data-zero={index === 0 ? "" : undefined}
              >
                <em>{tick(value)}</em>
              </span>
            ))}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              {wide.toReversed().map(({ key, kind, values }) => (
                <path key={key} data-kind="spread" data-of={kind} d={band(values)} />
              ))}
              {joined
                ? lines
                    .toReversed()
                    .map(({ key, kind, values, hot }) => (
                      <path
                        key={key}
                        data-kind={kind}
                        data-hot={hot === true ? "" : undefined}
                        d={path(values)}
                      />
                    ))
                : null}
            </svg>
            {marks.flatMap(({ kind, values }) =>
              values.map((value, index) => (
                <i
                  // Every run lists its samples or workloads in the same order.
                  key={`${kind} ${String(index)}`}
                  data-kind="sample"
                  data-of={kind}
                  style={{ left: `${String(x(point))}%`, top: `${String(y(value))}%` }}
                />
              )),
            )}
            {dotted
              .toReversed()
              .map(({ key, kind, values }) =>
                values.map((value, at) =>
                  value === null ? null : (
                    <i
                      key={`${key} ${String(at)}`}
                      data-kind={kind}
                      data-chosen={at === point ? "" : undefined}
                      data-hollow={kind === "now" && ring?.(at) === true ? "" : undefined}
                      style={{ left: `${String(x(at))}%`, top: `${String(y(value[0] ?? 0))}%` }}
                    />
                  ),
                ),
              )}
            <input
              type="range"
              aria-label={`${joined ? "Run" : "Workload"}. ${title}`}
              aria-valuetext={`${nameOf(point)}: ${dotted
                .map(({ key, values }) => `${key} ${tick(values[point]?.[0] ?? 0)}`)
                .join(", ")}`}
              min={0}
              max={steps - 1}
              step={1}
              value={point}
              onChange={(event) => {
                onPoint(Number(event.target.value))
              }}
              onPointerDown={(event) => {
                event.preventDefault()
                event.currentTarget.focus()
              }}
              onPointerMove={(event) => {
                const { left, width } = event.currentTarget.getBoundingClientRect()
                const at = Math.floor(((event.clientX - left) / width) * steps)
                onPoint(Math.min(steps - 1, Math.max(0, at)))
              }}
            />
            <hr style={{ left: `${String(x(point))}%` }} />
          </div>
          <div className="time-axis" aria-hidden="true">
            {named.map((at) => (
              <span
                key={at}
                // A long name at either end leans inwards.
                style={{
                  left: `${String(x(at))}%`,
                  translate: `-${String(steps <= 7 ? 50 : x(at))}% 0`,
                }}
                data-chosen={at === point ? "" : undefined}
              >
                {nameOf(at)}
              </span>
            ))}
          </div>
        </div>
        {beside}
      </div>
    </figure>
  )
}
