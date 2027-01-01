import { useEffect, useRef, type KeyboardEvent } from "react"
import { loadOptics, type Optics } from "@/lib/optics"
import { lineStyle } from "./line"
import type { MapSpec } from "./map-spec"

export function Network({ map, active }: { map: MapSpec; active: string }) {
  const { manifest, view, positions } = map
  const apiRef = useRef<Optics | null>(null)
  useEffect(() => {
    void loadOptics().then((engine) => {
      apiRef.current = engine
    })
  }, [])
  function move(event: KeyboardEvent<HTMLAnchorElement>) {
    const axis: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const dir = axis[event.key]
    if (!dir || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
    const [dx, dy] = dir
    const from = event.currentTarget
    const root = from.closest(".drawing")
    if (!root) return
    event.preventDefault()
    const origin = from.getBoundingClientRect()
    let best = Infinity
    let target: HTMLAnchorElement | null = null
    for (const link of root.querySelectorAll<HTMLAnchorElement>("a")) {
      const rect = link.getBoundingClientRect()
      const x = rect.left + rect.width / 2 - origin.left - origin.width / 2
      const y = rect.top - origin.top
      const forward = dx * x + dy * y
      if (forward < 1) continue
      const side = dy * x - dx * y
      const score = apiRef.current?.distance(forward, side) ?? forward * forward + 3 * side * side
      if (score < best) {
        best = score
        target = link
      }
    }
    if (target) {
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: "nearest" })
      target.click()
    }
  }
  return (
    <div className="drawing">
      <svg viewBox={`0 ${String(view.top)} 900 ${String(view.height)}`} aria-hidden="true">
        <defs>
          <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="var(--ar-line-strong)" />
          </pattern>
        </defs>
        <rect y={view.top} width="900" height={view.height} fill="url(#grid)" />
        {map.rails.map(({ line, d }) => {
          const track = manifest.tracks.find((item) => item.name === line)
          return (
            <g
              key={d}
              className={track?.steps.includes(active) === true ? "" : "rail-muted"}
              stroke={track?.color}
              fill="none"
            >
              <path d={d} strokeWidth="7" />
              <path
                d={d}
                className="pulse"
                stroke="var(--ar-bg-raised)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="10 170"
              />
            </g>
          )
        })}
        <g fill="var(--ar-fg-muted)" fontSize="13" fontFamily="monospace">
          {map.notes.map(([x, y, text]) => (
            <text key={text} x={x} y={y}>
              {text}
            </text>
          ))}
        </g>
      </svg>
      {manifest.tracks.map(({ name, color, steps }, line) => (
        <div className="route" key={name} style={lineStyle(color)}>
          <strong>{name}</strong>
          {steps.map((id) => {
            const [x, y] = positions[id] ?? [0, 0]
            // An interchange belongs to two lines. The drawing needs it once, the phone list twice.
            const again = manifest.tracks.slice(0, line).some((track) => track.steps.includes(id))
            return (
              <a
                key={id}
                className={again ? "again" : undefined}
                onKeyDown={move}
                href={"#" + id}
                style={{
                  left: String(x / 9) + "%",
                  top: String(((y - view.top) / view.height) * 100) + "%",
                }}
                data-interchange={map.interchanges.includes(id) ? "" : undefined}
                data-label={map.labels[id]}
                aria-current={active === id ? "true" : undefined}
              >
                <i />
                <b>{manifest.nodes[id]?.[0]}</b>
              </a>
            )
          })}
        </div>
      ))}
    </div>
  )
}
