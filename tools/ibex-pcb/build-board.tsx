/*
 * Build the Ibex board with tscircuit and write the drawing the site renders:
 *
 *   cd tools/ibex-pcb && bun install && bun run build
 *
 * The output is board geometry only (pads, holes, copper, silkscreen), in millimetres with the
 * origin at the board's top-left and y pointing down (SVG's frame), plus the routed polylines the
 * critical path follows. The site draws it in its own palette, per theme.
 */
import { Circuit } from "tscircuit"

import { BLOCKS, BOARD, Board, CHAINS } from "./board"

const OUT = new URL("../../apps/web/src/data/content/ibex/pcb.json", import.meta.url)

type Any = Record<string, any>
type Pt = [number, number]

const r2 = (v: number) => Math.round(v * 100) / 100
const toSvg = (x: number, y: number): Pt => [r2(x + BOARD.width / 2), r2(BOARD.height / 2 - y)]

const circuit = new Circuit()
circuit.add(<Board />)
await circuit.renderUntilSettled()
const json = circuit.getCircuitJson() as Any[]
const of = (type: string) => json.filter((e) => e.type === type)

const errors = json.filter((e) => String(e.type).endsWith("_error"))
if (errors.length > 0) {
  for (const e of errors) console.error(e.type, e.message)
  process.exit(1)
}

// Names: source component → "U3"; pcb component → name; pcb port → "U3.9".
const sourceName = new Map(of("source_component").map((c) => [c.source_component_id, c.name]))
const pcbName = new Map(
  of("pcb_component").map((c) => [c.pcb_component_id, sourceName.get(c.source_component_id)]),
)
const sourcePort = new Map(of("source_port").map((p) => [p.source_port_id, p]))
const portKey = (sp: Any) => `${sourceName.get(sp.source_component_id)}.${sp.pin_number}`
const pcbPorts = new Map<string, Pt>()
for (const p of of("pcb_port")) {
  const sp = sourcePort.get(p.source_port_id)
  if (sp !== undefined) pcbPorts.set(portKey(sp), toSvg(p.x, p.y))
}

const parts = of("pcb_component").map((c) => {
  const name = pcbName.get(c.pcb_component_id) as string
  const [x, y] = toSvg(c.center.x, c.center.y)
  return { name, block: BLOCKS[name] ?? null, x, y, w: r2(c.width), h: r2(c.height) }
})

const pads = of("pcb_smtpad").map((p) => {
  const [x, y] = toSvg(p.x, p.y)
  return p.shape === "circle"
    ? { shape: "circle", x, y, r: r2(p.radius) }
    : { shape: "rect", x, y, w: r2(p.width), h: r2(p.height) }
})

const holes = [
  ...of("pcb_plated_hole").map((h) => {
    const [x, y] = toSvg(h.x, h.y)
    const square = String(h.shape).includes("rect")
    return {
      x,
      y,
      d: r2(h.hole_diameter),
      outer: r2(square ? h.rect_pad_width : (h.outer_diameter ?? h.hole_diameter * 1.6)),
      square,
    }
  }),
]
const mounts = of("pcb_hole").map((h) => {
  const [x, y] = toSvg(h.x, h.y)
  return { x, y, d: r2(h.hole_diameter) }
})

// Copper: each routed trace split into runs on one layer.
interface Run {
  layer: string
  w: number
  pts: Pt[]
}
const traceRuns = (t: Any): Run[] => {
  const runs: Run[] = []
  for (const p of t.route as Any[]) {
    if (p.route_type !== "wire") continue
    const last = runs.at(-1)
    const pt = toSvg(p.x, p.y)
    if (last !== undefined && last.layer === p.layer) last.pts.push(pt)
    else {
      const prev = last?.pts.at(-1)
      runs.push({ layer: p.layer, w: r2(p.width), pts: prev === undefined ? [pt] : [prev, pt] })
    }
  }
  return runs.filter((r) => r.pts.length > 1)
}
const copper = of("pcb_trace").flatMap(traceRuns)
const vias = of("pcb_via").map((v) => {
  const [x, y] = toSvg(v.x, v.y)
  return { x, y, d: r2(v.hole_diameter), outer: r2(v.outer_diameter) }
})

const silk = of("pcb_silkscreen_path").map((s) => ({
  w: r2(s.stroke_width),
  pts: (s.route as Any[]).map((p) => toSvg(p.x, p.y)),
}))
const labels = of("pcb_silkscreen_text").map((t) => {
  const [x, y] = toSvg(t.anchor_position.x, t.anchor_position.y)
  return { x, y, text: t.text as string, size: r2(t.font_size), rotation: t.ccw_rotation ?? 0 }
})

// The critical path: the routed polyline of each hop, joined by a crossing of the part between.
const traceBetween = (a: string, b: string): Pt[] => {
  const st = of("source_trace").find((t) => {
    const keys = (t.connected_source_port_ids as string[]).map((id) => {
      const sp = sourcePort.get(id)
      return sp === undefined ? "" : portKey(sp)
    })
    return keys.includes(a) && keys.includes(b)
  })
  if (st === undefined) throw new Error(`no trace between ${a} and ${b}`)
  const runs = of("pcb_trace")
    .filter(
      (t) => t.connection_name === st.source_trace_id || t.source_trace_id === st.source_trace_id,
    )
    .flatMap(traceRuns)
  const pts = runs.flatMap((r, i) => (i === 0 ? r.pts : r.pts.slice(1)))
  const start = pcbPorts.get(a)
  const first = pts[0]
  const last = pts.at(-1)
  if (start === undefined || first === undefined || last === undefined)
    throw new Error(`no route ${a}→${b}`)
  const d = (p: Pt) => Math.hypot(p[0] - start[0], p[1] - start[1])
  return d(first) <= d(last) ? pts : pts.toReversed()
}
const chains = Object.fromEntries(
  Object.entries(CHAINS).map(([key, hops]) => {
    const segments: { pts: Pt[]; inside: boolean }[] = []
    hops.forEach(([a, b], i) => {
      const prev = hops[i - 1]
      if (prev !== undefined) {
        const arrived = pcbPorts.get(prev[1])
        const leaves = pcbPorts.get(a)
        const part = parts.find((p) => p.name === a.split(".")[0])
        if (arrived !== undefined && leaves !== undefined && part !== undefined)
          segments.push({ pts: [arrived, [part.x, part.y], leaves], inside: true })
      }
      segments.push({ pts: traceBetween(a, b), inside: false })
    })
    return [key, segments]
  }),
)

const out = {
  generator: "tscircuit",
  board: { w: BOARD.width, h: BOARD.height },
  parts,
  pads,
  holes,
  mounts,
  copper,
  vias,
  silk,
  labels,
  chains,
}
await Bun.write(OUT, JSON.stringify(out) + "\n")
console.log(
  `${parts.length} parts, ${pads.length} pads, ${copper.length} copper runs, ${vias.length} vias -> ${OUT.pathname}`,
)
