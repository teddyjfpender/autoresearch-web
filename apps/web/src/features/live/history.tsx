import type { StationProgress } from "@/lib/stack-manifest"

export type HistoryData = NonNullable<StationProgress["history"]>

const DAY = 86_400_000
const time = (at: string | number = 0) => (typeof at === "number" ? at : Date.parse(`${at}Z`))
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
})
const amount = (value: number) =>
  value.toLocaleString("en-GB", { maximumSignificantDigits: Math.abs(value) >= 1000 ? 5 : 3 })

/** Round steps from zero, about four of them. */
function ticks(top: number) {
  const power = 10 ** Math.floor(Math.log10(top / 4))
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * power >= top / 4) ?? 10) * power
  return Array.from({ length: Math.floor(top / step) + 1 }, (_, index) => index * step)
}

/** The last point measured at or before a moment, or the first. */
export const pointAt = ({ points }: HistoryData, at: string | undefined) =>
  Math.max(0, at === undefined ? 0 : points.findLastIndex(([date]) => time(date) <= time(at)))

/** Versions open on the newest, and a run opens where its two lines are furthest apart. */
export function firstPoint({ axis, points }: HistoryData) {
  if (axis !== "seconds") return points.length - 1
  const gaps = points.map(([, now, before]) => Math.abs(Number(now) - Number(before)))
  return gaps.indexOf(Math.max(...gaps))
}

/** One measurement of every dated version, or of one run in seconds. Each dot was measured, and the line only joins them. */
export function History({
  history,
  point,
  onPoint,
}: {
  history: HistoryData
  point: number
  onPoint: (point: number) => void
}) {
  const { title, unit, names, axis, points } = history
  const run = axis === "seconds"
  const dates = points.map(([at]) => time(at))
  const from = Math.min(...dates)
  const to = Math.max(...dates)
  const x = (at: number) => ((at - from) / (to - from)) * 100
  const values = names.map((_, line) => points.map((row) => Number(row[line + 1])))
  const top = Math.max(...values.flat()) * 1.08
  const y = (value: number) => 100 - (value / top) * 100
  const chosen = dates[point] ?? to
  const days = run
    ? []
    : Array.from({ length: Math.floor(to / DAY) - Math.ceil(from / DAY) + 1 }, (_, index) => {
        return (Math.ceil(from / DAY) + index) * DAY
      })
  /** A few hours are marked by the clock, with midnight by its date, and more by the day. */
  const marks = run
    ? [0, 0.25, 0.5, 0.75, 1].map((at) => at * to)
    : days.length > 1
      ? days
      : days.length === 1
        ? [from, ...days, to]
        : dates
  const mark = (at: number) =>
    run ? `${at.toFixed(1)} s` : days.includes(at) ? day.format(at) : clock.format(at)
  const moment = run ? `${chosen.toFixed(2)} s` : `${day.format(chosen)}, ${clock.format(chosen)}`
  return (
    <figure className="series">
      <figcaption>
        {title}
        <div>
          <time>{moment}</time>
          {names.map((name, line) => (
            <span key={name} data-kind={line === 0 ? "now" : "original"}>
              {names.length > 1 ? name : null}{" "}
              <b>
                {amount(values[line]?.[point] ?? 0)} {unit}
              </b>
            </span>
          ))}
        </div>
      </figcaption>
      <div className="time-chart" data-history>
        <div className="plot">
          {ticks(top).map((tick) => (
            <span
              key={tick}
              style={{ top: `${String(y(tick))}%` }}
              data-zero={tick === 0 ? "" : undefined}
            >
              <em>{amount(tick)}</em>
            </span>
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {values
              .map((line, index) => (
                <path
                  key={names[index]}
                  data-kind={index === 0 ? "now" : "original"}
                  d={line
                    .map(
                      (value, at) =>
                        `${at === 0 ? "M" : "L"}${x(dates[at] ?? to).toFixed(2)} ${y(value).toFixed(2)}`,
                    )
                    .join("")}
                />
              ))
              .toReversed()}
          </svg>
          {(run ? [] : values).map((line, index) =>
            line.map((value, at) => (
              <i
                key={`${names[index] ?? ""} ${String(points[at]?.[0])}`}
                data-kind={index === 0 ? "now" : "original"}
                data-chosen={at === point ? "" : undefined}
                style={{ left: `${String(x(dates[at] ?? to))}%`, top: `${String(y(value))}%` }}
              />
            )),
          )}
          <input
            type="range"
            aria-label={`Version. ${title}`}
            aria-valuetext={`${moment}, ${values.map((line) => `${amount(line[point] ?? 0)} ${unit}`).join(", ")}`}
            min={0}
            max={points.length - 1}
            step={1}
            value={point}
            onChange={(event) => {
              onPoint(Number(event.target.value))
            }}
            onPointerDown={(event) => {
              // The dots are not evenly spaced, so the pointer picks by date and the keys by step.
              event.preventDefault()
              event.currentTarget.focus()
            }}
            onPointerMove={(event) => {
              const { left, width } = event.currentTarget.getBoundingClientRect()
              const at = from + ((event.clientX - left) / width) * (to - from)
              const near = dates.reduce(
                (best, date, index) =>
                  Math.abs(date - at) < Math.abs((dates[best] ?? 0) - at) ? index : best,
                0,
              )
              if (near !== point) onPoint(near)
            }}
          />
          <hr style={{ left: `${String(x(chosen))}%` }} />
        </div>
        <div className="time-axis" aria-hidden="true">
          {marks.map((at) => (
            <span key={at} style={{ left: `${String(x(at))}%` }}>
              {mark(at)}
            </span>
          ))}
        </div>
      </div>
    </figure>
  )
}
