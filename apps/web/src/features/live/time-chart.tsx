import type { StationProgress } from "@/lib/stack-manifest"

/** Round steps that give about four grid lines. */
function ticks(low: number, high: number) {
  const rough = (high - low) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 5, 10].find((n) => n * power >= rough) ?? 10) * power
  const out: number[] = []
  for (let at = Math.ceil(low / step) * step; at <= high; at += step) out.push(Math.round(at) + 0)
  return out
}

/** One measurement through time. The handle of the slider is the playhead. */
export function TimeChart({
  lines,
  version,
  compare,
  chart,
  onSeek,
}: {
  lines: readonly (readonly (number | null)[])[]
  version: number
  compare: boolean
  chart: NonNullable<StationProgress["chart"]>
  onSeek: (frame: number) => void
}) {
  const frames = lines[0]?.length ?? 2
  const [from, to, label] = chart.band ?? []
  const values = lines.flat().filter((value) => value !== null)
  if (chart.zero !== undefined) values.push(0)
  if (typeof to === "number") values.push(to)
  const spread = Math.max(...values) - Math.min(...values)
  const low = Math.min(...values) - spread * 0.06
  const high = Math.max(...values) + spread * 0.08
  const y = (value: number) => 100 - ((value - low) / (high - low)) * 100
  /** The chosen round is drawn last, so it sits on top. */
  const order = [...[...lines.keys()].toReversed().filter((index) => index !== version), version]
  const seconds = (frames - 1) / 60
  return (
    <div className="time-chart">
      <div className="plot">
        {ticks(low, high).map((tick) => (
          <span
            key={tick}
            style={{ top: `${String(y(tick))}%` }}
            data-zero={tick === 0 ? "" : undefined}
          >
            <em>{tick.toLocaleString("en-GB").replace("-", "−")}</em>
            {tick === 0 && chart.zero !== undefined ? <b>{chart.zero}</b> : null}
          </span>
        ))}
        {typeof from === "number" && typeof to === "number" ? (
          <div
            className="band"
            style={{ top: `${String(y(to))}%`, bottom: `${String(100 - y(from))}%` }}
          >
            {label}
          </div>
        ) : null}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {order.map((index) => {
            let pen = "M"
            const d = (lines[index] ?? [])
              .map((value, frame) => {
                if (value === null) {
                  pen = "M"
                  return ""
                }
                const point = `${pen}${((frame / (frames - 1)) * 100).toFixed(2)} ${y(value).toFixed(2)}`
                pen = "L"
                return point
              })
              .join("")
            const kind = index === version ? "now" : index === 0 && compare ? "original" : "other"
            return <path key={index} d={d} data-kind={kind} />
          })}
        </svg>
        <input
          type="range"
          aria-label={`Time. ${chart.title}`}
          min={0}
          max={frames - 1}
          step={1}
          defaultValue={0}
          data-playhead
          onChange={(event) => {
            onSeek(Number(event.target.value))
          }}
        />
      </div>
      <div className="time-axis" aria-hidden="true">
        {[0, 0.25, 0.5, 0.75, 1].map((at) => (
          <span key={at}>{(at * seconds).toFixed(1)} s</span>
        ))}
      </div>
    </div>
  )
}
