import { useEffect, useRef, type KeyboardEvent } from "react"
import { loadOptics, type Optics } from "@/lib/optics"
import { lineStyle } from "./line"
import stack from "../../../public/starknet.json"

type Station = keyof typeof stack.nodes
// A 900 × 540 drafting grid shared by the rails and station hit targets. The contracts row sits
// above zero, so y starts at -90.
const positions: Record<Station, [number, number]> = {
  jezero: [58, 136],
  node: [198, 136],
  executor: [352, 136],
  snos: [507, 136],
  cairo: [670, 136],
  verify: [838, 136],
  math: [198, -48],
  signatures: [400, -48],
  clob: [602, -48],
  hairy: [198, 42],
  lean: [352, 42],
  oracle: [570, 42],
  c: [507, 228],
  "vm-c": [670, 228],
  blood: [507, 312],
  "vm-blood": [670, 312],
  wasm: [826, 264],
  tstwo: [826, 400],
  rv64: [198, 400],
}
// Painted in order, so the replay line sits on top. C and Blood leave the executor side by side.
const rails = [
  { track: 3, d: "M198 -48V42", reference: true },
  { track: 6, d: "M198 -48H602" },
  { track: 3, d: "M198 42H570", reference: true },
  { track: 3, d: "M352 42V136", reference: true },
  { track: 4, d: "M670 228H792Q826 228 826 262V400" },
  { track: 2, d: "M348.5 136V278Q348.5 312 382.5 312H670" },
  { track: 1, d: "M355.5 136V194Q355.5 228 389.5 228H670" },
  { track: 5, d: "M58 400H352" },
  { track: 0, d: "M58 136H838" },
]
// Where a passenger could change lines.
const interchanges: ReadonlySet<Station> = new Set<Station>(["executor", "vm-c"])
export function Network({ active }: { active: Station }) {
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
      <svg viewBox="0 -90 900 540" aria-hidden="true">
        <defs>
          <pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="var(--ar-line-strong)" />
          </pattern>
        </defs>
        <rect y="-90" width="900" height="540" fill="url(#grid)" />
        {rails.map(({ track, d, reference = false }) => (
          <g
            key={d}
            className={stack.tracks[track]?.steps.includes(active) === true ? "" : "rail-muted"}
            stroke={stack.tracks[track]?.color}
            fill="none"
          >
            <path d={d} strokeWidth="7" strokeDasharray={reference ? "7 5" : undefined} />
            {reference ? null : (
              <path
                d={d}
                className="pulse"
                stroke="var(--ar-bg-raised)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="10 170"
              />
            )}
          </g>
        ))}
        <g fill="var(--ar-fg-muted)" fontSize="13" fontFamily="monospace">
          <text x="39" y="-42">
            CONTRACTS
          </text>
          <text x="39" y="48">
            CHECKS
          </text>
          <text x="43" y="243">
            EXECUTION
          </text>
          <text x="43" y="261">
            VARIANTS
          </text>
          <text x="40" y="373">
            ETHEREUM
          </text>
          <text x="44" y="426">
            Block
          </text>
          <text x="307" y="426">
            Proof
          </text>
          <text x="417" y="409">
            Separate benchmark
          </text>
        </g>
      </svg>
      {stack.tracks.map(({ name, color, steps }) => (
        <div className="route" key={name} style={lineStyle(color)}>
          <strong>{name}</strong>
          {steps.map((id) => {
            const station = id as Station
            const [x, y] = positions[station]
            return (
              <a
                key={id}
                onKeyDown={move}
                href={"#" + id}
                style={{ left: String(x / 9) + "%", top: String((y + 90) / 5.4) + "%" }}
                data-interchange={interchanges.has(station) ? "" : undefined}
                aria-current={active === id ? "true" : undefined}
              >
                <i />
                <b>{stack.nodes[station][0]}</b>
              </a>
            )
          })}
        </div>
      ))}
    </div>
  )
}
