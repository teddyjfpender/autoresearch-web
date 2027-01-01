/**
 * Every static path of the walk-step circuit bench, computed once at module load with the
 * Anatomy kit, plus builders for the parts that change shape each frame. World units: x is
 * circuit time (left to right), y runs across the wires toward the front, z is up. The camera
 * sits nearly square to the wires so the bench reads like a circuit diagram.
 */
import {
  boxCorners,
  corners,
  cylinder,
  fitProjection,
  haloOf,
  insetPlan,
  iso,
  lineOnTop,
  planOutline,
  ring,
  sideSeam,
  slabOf,
  translateAlong,
  type Flat,
  type Plan,
  type Point3,
} from "./iso-kit"
import { ENTRIES, GATE_X, INDEX_QUBITS, OUTPUT_QUBITS, SLICE, STATIONS } from "./model"

export const WIDTH = 640
export const HEIGHT = 250
const AZIMUTH = 88
const ELEVATION = 56

// ---------------------------------------------------------------- wires

const PITCH = 5
export const INDEX_Y = Array.from({ length: INDEX_QUBITS }, (_, i) => -32 + i * PITCH)
export const OUTPUT_Y = Array.from({ length: OUTPUT_QUBITS }, (_, i) => -13 + i * PITCH)
export const SYSTEM_Y = Array.from({ length: SLICE }, (_, i) => 11 + i * PITCH)
export const CONTROL_Y = 55

const WIRE_X0 = 38
const WIRE_X1 = 246
const RAIL_H = 1
export const PUCK_X = 47
const PUCK_R = 2.1
const PUCK_H = 1.6
const PUCK_TOP = RAIL_H + PUCK_H

export const BASE: Plan = { x: -40, y: -42, w: 296, d: 104, r: 6 }
const BASE_H = 6

export const P = fitProjection([...boxCorners(BASE, -BASE_H, 0), [8, -36, 18]], WIDTH, HEIGHT, {
  pad: 6,
  azimuth: AZIMUTH,
  elevation: ELEVATION,
})

export const at = (point: Point3): Flat => iso(point, P)
export const along = (by: Point3) => translateAlong(P, by)

const slab = (plan: Plan, z: number, h: number, steps = 4, bevel = 0) =>
  slabOf(plan, z, h, P, steps, bevel)
const box = (x: number, y: number, w: number, d: number, z: number, h: number) =>
  slab({ x, y, w, d, r: 0.5 }, z, h, 3, 0.2)

export const BASE_ART = {
  halo: haloOf(BASE, -BASE_H, BASE_H, P),
  slab: slab(BASE, -BASE_H, BASE_H, 8, 1.2),
  seam: sideSeam(BASE, -BASE_H + 2, P, 8),
  groove: planOutline(insetPlan(BASE, 3.5), 0, P),
  screws: corners(BASE, 7).map(([x, y]) => at([x, y, 0])),
}

const rail = (y: number) =>
  slab({ x: WIRE_X0, y: y - 0.55, w: WIRE_X1 - WIRE_X0, d: 1.1, r: 0.5 }, 0, RAIL_H, 3)
const ends = (y: number) => [
  box(WIRE_X0 - 3, y - 1.4, 3, 2.8, 0, 2),
  box(WIRE_X1, y - 1.4, 3, 2.8, 0, 2),
]

export const WIRES = {
  index: INDEX_Y.map(rail),
  output: OUTPUT_Y.map(rail),
  system: SYSTEM_Y.map(rail),
  control: [rail(CONTROL_Y)],
  ends: [...INDEX_Y, ...OUTPUT_Y, ...SYSTEM_Y, CONTROL_Y].flatMap(ends),
}

/** Register labels, as screen points just left of each band. */
const bandLabel = (ys: readonly number[], x = WIRE_X0 - 5): Flat => {
  const mid = ((ys[0] ?? 0) + (ys.at(-1) ?? 0)) / 2
  return at([x, mid, 0])
}
export const LABELS = {
  index: bandLabel(INDEX_Y, 0),
  output: bandLabel(OUTPUT_Y),
  system: bandLabel(SYSTEM_Y),
  control: bandLabel([CONTROL_Y]),
}

// ---------------------------------------------------------------- qubit pucks (fixed: the state now)

const puck = (y: number) => cylinder(PUCK_X, y, PUCK_R, RAIL_H, PUCK_H, P, 26, 0.2)
export const PUCKS = {
  index: INDEX_Y.map(puck),
  output: OUTPUT_Y.map(puck),
  system: SYSTEM_Y.map(puck),
  control: puck(CONTROL_Y),
}
/** Screen point beside a system qubit, for its X/Y/Z glyph. */
export const glyphAt = (q: number): Flat => at([PUCK_X + 4.2, SYSTEM_Y[q] ?? 0, PUCK_TOP])

// ---------------------------------------------------------------- amplitude bars beside the index

const HIST: Plan = { x: 6, y: -36, w: 28, d: 18, r: 1.2 }
const BAR = 3.2
const BAR_MAX = 16
const barX = (i: number) => HIST.x + 2 + i * 4.3
const BAR_Y = -28.6

export const HIST_ART = {
  plate: slab(HIST, 0, 1.6, 4, 0.3),
  seam: sideSeam(HIST, 0.6, P, 4),
  wells: Array.from({ length: ENTRIES }, (_, i) =>
    planOutline({ x: barX(i) - 0.5, y: BAR_Y - 0.5, w: BAR + 1, d: BAR + 1, r: 0.5 }, 1.6, P),
  ).join(""),
}
export const barLabelAt = (i: number): Flat => at([barX(i) + BAR / 2, BAR_Y + BAR + 4.5, 1.6])
export const barTopAt = (i: number, level: number): Flat =>
  at([barX(i) + BAR / 2, BAR_Y + BAR / 2, 1.6 + level * BAR_MAX + 2.5])

export const barOf = (i: number, level: number) =>
  level < 0.01
    ? null
    : slab({ x: barX(i), y: BAR_Y, w: BAR, d: BAR, r: 0.4 }, 1.6, level * BAR_MAX, 3, 0.2)

// ---------------------------------------------------------------- gates

const BLOCK_HALF = 10
const BLOCK_H = 4.5
const span = (ys: readonly number[]) => [Math.min(...ys) - 3, Math.max(...ys) + 3] as const
const GATE_WIRES: readonly (readonly number[])[] = [
  [...INDEX_Y, ...OUTPUT_Y],
  SYSTEM_Y,
  [...INDEX_Y, ...OUTPUT_Y],
  INDEX_Y,
]

export const GATES = STATIONS.map((_, k) => {
  const cx = GATE_X[k] ?? 0
  const [y0, y1] = span(GATE_WIRES[k] ?? [])
  const plan: Plan = { x: cx - BLOCK_HALF, y: y0, w: BLOCK_HALF * 2, d: y1 - y0, r: 1.4 }
  return {
    halo: haloOf(plan, 0, BLOCK_H, P),
    block: slab(plan, 0, BLOCK_H, 4, 0.6),
    inset: planOutline(insetPlan(plan, 1.4), BLOCK_H, P),
    label: at([cx, (y0 + y1) / 2, BLOCK_H]),
    cost: at([cx, y1 + 3.6, 0]),
  }
})

/** SELECT's control: a line from the index wires to PE, with a dot on each control wire. */
const SEL_X = GATE_X[1]
export const CONTROL_ART = {
  line: lineOnTop([SEL_X, INDEX_Y[0] ?? 0], [SEL_X, CONTROL_Y], RAIL_H + 0.05, P),
  dots: [...INDEX_Y, CONTROL_Y].map((y) => at([SEL_X, y, RAIL_H + 0.05])),
  rings: [...INDEX_Y, CONTROL_Y].map((y) => ring(SEL_X, y, 1.3, RAIL_H, P, 16)).join(""),
}
