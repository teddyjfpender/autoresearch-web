/**
 * The pure model behind the walk-step figure: the state of every drawn qubit, the gate acting,
 * and a plain-words caption, as a function of a clock. Everything the drawing shows comes from
 * here.
 *
 * The table is a toy: six terms (a 3-qubit index), a 4-qubit lookup output, made-up weights and
 * Pauli strings on an 8-qubit slice of the 108-qubit system register. The Toffoli counts follow
 * the usual shape of the costs (a lookup pays about one Toffoli per entry, SELECT's unary
 * iteration about one per entry, uncomputing a lookup and the reflection far fewer); they are not
 * FeMoco's.
 */

export const ENTRIES = 6
export const INDEX_QUBITS = 3
export const OUTPUT_QUBITS = 4
export const SLICE = 8
export const SYSTEM_QUBITS = 108

/** Toy |coefficients| of the six terms. Amplitudes go as their square roots. */
export const WEIGHTS = [12, 2, 1, 6, 1, 2] as const
const TOTAL_WEIGHT = WEIGHTS.reduce((sum, w) => sum + w, 0)
export const AMPLITUDES = WEIGHTS.map((w) => Math.sqrt(w / Math.max(...WEIGHTS)))

/** The data the lookup returns for each entry, one bit per output qubit. */
export const DATA: readonly (readonly number[])[] = [
  [1, 0, 1, 1],
  [0, 1, 1, 0],
  [1, 1, 0, 0],
  [0, 0, 1, 1],
  [1, 0, 0, 1],
  [0, 1, 0, 1],
]

/** The system slice starts in a reference state: the low orbitals filled. */
export const REFERENCE = [1, 1, 1, 1, 0, 0, 0, 0] as const

export type Pauli = "X" | "Y" | "Z"
/** Each term's Pauli string on the slice: [qubit, Pauli] pairs, identity elsewhere. */
export const TERMS: readonly (readonly (readonly [number, Pauli])[])[] = [
  [
    [1, "Z"],
    [2, "Z"],
  ],
  [
    [2, "X"],
    [3, "Z"],
    [5, "X"],
  ],
  [
    [0, "Y"],
    [1, "Z"],
    [4, "Y"],
  ],
  [
    [3, "Z"],
    [6, "Z"],
  ],
  [
    [1, "X"],
    [2, "Z"],
    [3, "Z"],
    [6, "X"],
  ],
  [
    [0, "Y"],
    [7, "Y"],
  ],
]

const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉"
export const termText = (j: number) =>
  (TERMS[j] ?? []).map(([q, p]) => `${p}${SUBSCRIPT[q] ?? String(q)}`).join("")

export type StationKey = "prepare" | "select" | "unprepare" | "reflect"

export interface Station {
  key: StationKey
  name: string
  /** Toffolis this gate spends in the toy. */
  chips: number
  /** Seconds of work inside the gate. */
  work: number
}

export const STATIONS: readonly Station[] = [
  { key: "prepare", name: "PREPARE", chips: 11, work: 6 },
  { key: "select", name: "SELECT", chips: 6, work: 7.2 },
  { key: "unprepare", name: "PREPARE†", chips: 8, work: 3.4 },
  { key: "reflect", name: "REFLECT", chips: 2, work: 3.4 },
]

export const TOTAL_CHIPS = STATIONS.reduce((sum, station) => sum + station.chips, 0)

/** World x of each gate's centre, and its half-width. */
export const GATE_X = [92, 136, 180, 222] as const
export const GATE_HALF = 15
export const START_X = 64
export const END_X = 250

const TRAVEL = 0.9
const EXIT = 2.4

interface Segment {
  kind: "travel" | "work" | "exit"
  station: number
  from: number
  to: number
}

const SEGMENTS: Segment[] = (() => {
  const out: Segment[] = []
  let clock = 0
  for (const [index, station] of STATIONS.entries()) {
    out.push({ kind: "travel", station: index, from: clock, to: clock + TRAVEL })
    clock += TRAVEL
    out.push({ kind: "work", station: index, from: clock, to: clock + station.work })
    clock += station.work
  }
  out.push({ kind: "exit", station: STATIONS.length, from: clock, to: clock + EXIT })
  return out
})()

export const LOOP = SEGMENTS.at(-1)?.to ?? 0

export const workSpan = (k: number): [number, number] => {
  const segment = SEGMENTS.find((s) => s.kind === "work" && s.station === k)
  return segment ? [segment.from, segment.to] : [0, 0]
}

export const arriveAt = (k: number) =>
  SEGMENTS.find((s) => s.kind === "travel" && s.station === k)?.from ?? 0

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const ease = (t: number) => {
  const u = clamp01(t)
  return u * u * (3 - 2 * u)
}
const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a))

/** What is left outside |0⟩ after PREPARE†, as a share of each amplitude (illustrative). */
export const RESIDUAL = 0.22

/** 0 = |0⟩, 1 = |1⟩, 0.5 = in superposition or entangled with the index. */
export interface Pose {
  station: number
  phase: "travel" | "work" | "exit"
  work: number
  /** World x of the time cursor. */
  x: number
  bars: number[]
  /** The |0⟩ bar carries a minus sign (after REFLECT). */
  minus: boolean
  index: number[]
  output: number[]
  outputLive: number
  system: number[]
  glyphs: (Pauli | null)[]
  /** Which pucks or bars are being changed right now. */
  hot: { bars: boolean[]; index: boolean; output: boolean[]; system: boolean[]; control: boolean }
  /** Term SELECT or PREPARE is on, or -1. */
  entry: number
  caption: string
  spent: number[]
}

const meanBit = (q: number) => {
  let sum = 0
  for (const [i, bits] of DATA.entries()) sum += (bits[q] ?? 0) * (WEIGHTS[i] ?? 0)
  return sum / TOTAL_WEIGHT
}

const FALSE = (n: number) => Array.from({ length: n }, () => false)

/** The whole circuit at clock `c` (seconds into one pass, wrapped). */
export function poseAt(c: number): Pose {
  const clock = ((c % LOOP) + LOOP) % LOOP
  const segment = SEGMENTS.find((s) => clock >= s.from && clock < s.to) ?? SEGMENTS[0]
  if (!segment) throw new Error("walk model has no segments")
  const local = clamp01((clock - segment.from) / (segment.to - segment.from))
  const k = segment.station
  const working = segment.kind === "work"
  const work = working ? local : segment.kind === "travel" ? 0 : 1
  const past = (index: number) => index < k || (index === k && segment.kind === "exit")

  const after = AMPLITUDES.map((a, i) => (i === 0 ? 1 : a * RESIDUAL))
  const pose: Pose = {
    station: k,
    phase: segment.kind,
    work,
    x: 0,
    bars: AMPLITUDES.map((_, i) => (i === 0 ? 1 : 0)),
    minus: false,
    index: [0, 0, 0],
    output: [0, 0, 0, 0],
    outputLive: 0,
    system: [...REFERENCE],
    glyphs: Array.from({ length: SLICE }, () => null),
    hot: {
      bars: FALSE(ENTRIES),
      index: false,
      output: FALSE(OUTPUT_QUBITS),
      system: FALSE(SLICE),
      control: false,
    },
    entry: -1,
    caption: "",
    spent: STATIONS.map((station, index) => (past(index) ? station.chips : 0)),
  }

  const gateIn = (i: number) => (GATE_X[i] ?? 0) - GATE_HALF + 2
  const gateOut = (i: number) => (GATE_X[i] ?? 0) + GATE_HALF - 2
  if (segment.kind === "travel") {
    const from = k === 0 ? START_X : gateOut(k - 1)
    pose.x = from + (gateIn(k) - from) * ease(local)
  } else if (working) pose.x = gateIn(k) + (gateOut(k) - gateIn(k)) * local
  else pose.x = gateOut(3) + (END_X - gateOut(3)) * ease(local / 0.3)

  if (past(0) && !past(2)) {
    pose.bars = [...AMPLITUDES]
    pose.index = [0.5, 0.5, 0.5]
    pose.output = DATA[0]?.map((_, q) => (meanBit(q) > 0 ? 0.5 : 0)) ?? []
    pose.outputLive = 1
  }
  if (past(2)) pose.bars = after
  if (past(3)) pose.minus = true

  const station = STATIONS[k]
  if (segment.kind === "travel") {
    pose.caption =
      k === 0
        ? "Start: every helper qubit is |0⟩; the system holds the molecule's state."
        : `Next: ${station?.name ?? ""}.`
  }
  if (segment.kind === "exit") {
    pose.caption =
      "One walk step done. Phase estimation repeats it about λ/ε times to read the energy."
  }
  if (!working) return pose

  const span = 1 / ENTRIES
  if (k === 0) {
    // Unary iteration over the table: each term's weight is loaded and its data looked up.
    const j = Math.min(ENTRIES - 1, Math.floor(work / span))
    const u = (work - j * span) / span
    pose.entry = j
    pose.outputLive = ramp(work, 0, 0.05)
    pose.bars = AMPLITUDES.map((a, i) => {
      const base = i === 0 ? 1 : 0
      return base + (a - base) * ramp((work - i * span) / span, 0.15, 0.7)
    })
    pose.hot.bars[j] = true
    pose.hot.index = true
    pose.index = [0.5, 0.5, 0.5]
    const bits = DATA[j] ?? []
    pose.output = bits.map((bit) => (u > 0.2 && u < 0.95 ? bit : 0))
    pose.hot.output = bits.map((bit) => bit === 1 && u > 0.2 && u < 0.95)
    if (work > 0.97) {
      pose.output = DATA[0]?.map(() => 0.5) ?? []
      pose.entry = -1
    }
    pose.spent[0] = Math.min(11, Math.round(work * 11))
    pose.caption =
      pose.entry >= 0
        ? `PREPARE: look up term ${String(j)} and load its weight into the index — its amplitude becomes √(${String(WEIGHTS[j] ?? 0)}/${String(TOTAL_WEIGHT)}) ≈ ${Math.sqrt((WEIGHTS[j] ?? 0) / TOTAL_WEIGHT).toFixed(2)}.`
        : "PREPARE: the index now holds all six terms at once, each weighted by √|coefficient|."
    return pose
  }

  if (k === 1) {
    // SELECT: in the branch where the index reads j, apply term j's Pauli string.
    const j = Math.min(ENTRIES - 1, Math.floor(work / span))
    const u = (work - j * span) / span
    pose.entry = j
    pose.hot.bars[j] = true
    pose.hot.control = true
    const acting = u > 0.12 && u < 0.88
    for (const [q, pauli] of TERMS[j] ?? []) {
      pose.hot.system[q] = acting
      pose.glyphs[q] = acting ? pauli : null
      if (acting && pauli !== "Z") pose.system[q] = 1 - (pose.system[q] ?? 0)
    }
    pose.spent[1] = Math.min(6, Math.round(work * 6))
    pose.caption = `SELECT: where index = ${String(j)}, apply term ${String(j)} = ${termText(j)} — X and Y flip a qubit, Z flips its sign.`
    return pose
  }

  if (k === 2) {
    pose.bars = AMPLITUDES.map((a, i) => a + ((after[i] ?? 0) - a) * ramp(work, 0.1, 0.7))
    pose.hot.bars = pose.hot.bars.map(() => work < 0.75)
    pose.hot.index = work > 0.5
    pose.index = pose.index.map(() => (work > 0.7 ? 0 : 0.5))
    pose.output = pose.output.map((v) => (work > 0.45 ? 0 : v))
    pose.hot.output = pose.output.map(() => work > 0.3 && work < 0.8)
    pose.outputLive = 1 - ramp(work, 0.7, 0.95)
    pose.spent[2] = Math.min(8, Math.round(work * 8))
    pose.caption =
      "PREPARE†: undo the loading — the weights are unloaded, the lookup is erased and its qubits freed."
    return pose
  }

  pose.minus = work > 0.35
  pose.hot.bars[0] = true
  pose.hot.index = true
  pose.spent[3] = work > 0.6 ? 2 : work > 0.35 ? 1 : 0
  pose.caption =
    "REFLECT: flip the sign of the index's |0⟩ part — this turns the block into one walk step."
  return pose
}

export const qubitsLive = (pose: Pose) =>
  1 + INDEX_QUBITS + SYSTEM_QUBITS + (pose.outputLive > 0.5 ? OUTPUT_QUBITS : 0)

export function readoutOf(pose: Pose) {
  const spent = pose.spent.reduce((sum, value) => sum + value, 0)
  return `Toffolis ${String(spent)}/${String(TOTAL_CHIPS)} · qubits ${String(qubitsLive(pose))}`
}
