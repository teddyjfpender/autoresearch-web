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
export function ticks(top: number) {
  const power = 10 ** Math.floor(Math.log10(top / 4))
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * power >= top / 4) ?? 10) * power
  return Array.from({ length: Math.floor(top / step) + 1 }, (_, index) => index * step)
}

/** Runs of points measured with the same tools, each as the place of its first point and the next one's. */
const erasOf = (tools: readonly string[]) =>
  tools.flatMap((name, from) => {
    if (name === tools[from - 1]) return []
    const end = tools.findIndex((other, index) => index > from && other !== name)
    return [{ name, from, to: end < 0 ? tools.length : end }]
  })

/** The last point measured at or before a moment, or the first. */
export const pointAt = ({ points }: HistoryData, at: string | undefined) =>
  Math.max(0, at === undefined ? 0 : points.findLastIndex(([date]) => time(date) <= time(at)))

/** Versions open on the newest, and a run opens where its two lines are furthest apart. */
export function firstPoint({ axis, points }: HistoryData) {
  if (axis !== "seconds") return points.length - 1
  const gaps = points.map(([, now, before]) => Math.abs(Number(now) - Number(before)))
  return gaps.indexOf(Math.max(...gaps))
}

/**
 * One measurement of every dated version, or of one run in seconds. Each dot was measured, and the
 * line only joins them. Where a dot is a mean, its interval is a band and the chosen one shows
 * everything it is the mean of. Other tools measure the same code otherwise, so no line crosses there.
 */
export function History({
  history,
  point,
  onPoint,
  hollow,
}: {
  history: HistoryData
  point: number
  /** True for a point that is not a verified result, which is drawn as a ring. */
  hollow?: (point: number) => boolean
  onPoint: (point: number) => void
}) {
  const { title, unit, names, axis, points, decimals, spread, samples, start, tools } = history
  const run = axis === "seconds"
  const even = axis === "runs"
  const read = (value: number) => (decimals === undefined ? amount(value) : value.toFixed(decimals))
  const dates = points.map(([at]) => time(at))
  const from = Math.min(...dates)
  const to = Math.max(...dates)
  const x = (at: number) => ((at - from) / (to - from)) * 100
  /** Where a point stands: by its date, or in the middle of its own step. */
  const across = (index: number) =>
    even ? ((index + 0.5) / points.length) * 100 : x(dates[index] ?? to)
  const values = names.map((_, line) => points.map((row) => Number(row[line + 1])))
  const top =
    Math.max(...values.flat(), ...(spread?.high ?? []), ...(samples?.values.flat() ?? [])) * 1.08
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
  const band = spread?.high
    .map((value, at) => [across(at), y(value)])
    .concat(spread.low.map((value, at) => [across(at), y(value)]).toReversed())
    .map(([left = 0, down = 0]) => `${left.toFixed(2)} ${down.toFixed(2)}`)
    .join("L")
  const interval =
    spread === undefined ? "" : `${read(spread.low[point] ?? 0)}–${read(spread.high[point] ?? 0)}`
  const moment = run ? `${chosen.toFixed(2)} s` : `${day.format(chosen)}, ${clock.format(chosen)}`
  return (
    <figure className="series">
      <figcaption>
        {title}
        <div>
          {even ? null : <time>{moment}</time>}
          {names.map((name, line) => (
            <span key={name} data-kind={line === 0 ? "now" : "original"}>
              {names.length > 1 || spread !== undefined ? name : null}{" "}
              <b>
                {read(values[line]?.[point] ?? 0)} {unit}
              </b>
            </span>
          ))}
          {spread === undefined ? null : (
            <span data-kind="spread">
              {spread.label}{" "}
              <b>
                {interval} {unit}
              </b>
            </span>
          )}
          {samples === undefined ? null : <span data-kind="sample">{samples.label}</span>}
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
            {band === undefined ? null : <path data-kind="spread" d={`M${band}Z`} />}
            {values
              .map((line, index) => (
                <path
                  key={names[index]}
                  data-kind={index === 0 ? "now" : "original"}
                  d={line
                    .map(
                      (value, at) =>
                        `${at === 0 || tools?.[at] !== tools?.[at - 1] ? "M" : "L"}${across(at).toFixed(2)} ${y(value).toFixed(2)}`,
                    )
                    .join("")}
                />
              ))
              .toReversed()}
          </svg>
          {tools === undefined
            ? null
            : erasOf(tools).map(({ name, from, to }) => (
                <div
                  key={from}
                  className="era"
                  style={{
                    left: `${String((from / points.length) * 100)}%`,
                    width: `${String(((to - from) / points.length) * 100)}%`,
                  }}
                >
                  {from === 0 ? null : <b>New tools, same code</b>}
                  <span>{name}</span>
                </div>
              ))}
          {samples?.values[point]?.map((value, index) => (
            // Every run lists the same blocks in the same order, so each mark stays one block.
            <i
              key={samples.blocks[index]}
              data-kind="sample"
              style={{ left: `${String(across(point))}%`, top: `${String(y(value))}%` }}
            />
          ))}
          {/* Painted like the lines, so the version that counts is on top. */}
          {(run ? [] : values)
            .map((line, index) =>
              line.map((value, at) => (
                <i
                  key={`${names[index] ?? ""} ${String(at)}`}
                  data-kind={index === 0 ? "now" : "original"}
                  data-chosen={at === point ? "" : undefined}
                  data-hollow={hollow?.(at) === true ? "" : undefined}
                  style={{ left: `${String(across(at))}%`, top: `${String(y(value))}%` }}
                />
              )),
            )
            .toReversed()}
          <input
            type="range"
            aria-label={`Version. ${title}`}
            aria-valuetext={`${moment}, ${values.map((line) => `${read(line[point] ?? 0)} ${unit}`).join(", ")}${tools === undefined ? "" : `, on ${tools[point] ?? ""}`}${spread === undefined ? "" : `, ${spread.label} ${interval} ${unit}`}`}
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
              const at = ((event.clientX - left) / width) * 100
              const near = points.reduce(
                (best, _, index) =>
                  Math.abs(across(index) - at) < Math.abs(across(best) - at) ? index : best,
                0,
              )
              if (near !== point) onPoint(near)
            }}
          />
          <hr style={{ left: `${String(across(point))}%` }} />
        </div>
        <div className="time-axis" aria-hidden="true">
          {even
            ? dates.map((at, index) => (
                <span
                  key={index === 0 ? "first" : at}
                  style={{ left: `${String(across(index))}%` }}
                  data-chosen={index === point ? "" : undefined}
                >
                  {index === 0 && start !== undefined ? (
                    start
                  ) : (
                    <>
                      {/* Many labels leave no room for a day that the one before already gave. */}
                      {dates.length > 8 &&
                      index > 1 &&
                      day.format(at) === day.format(dates[index - 1])
                        ? null
                        : `${day.format(at)} `}
                      <small>{clock.format(at)}</small>
                    </>
                  )}
                </span>
              ))
            : marks.map((at) => (
                <span key={at} style={{ left: `${String(x(at))}%` }}>
                  {mark(at)}
                </span>
              ))}
        </div>
      </div>
    </figure>
  )
}
