/**
 * The sub-circuits inside PREPARE, SELECT and PREPARE†, step by step, for the "inside the boxes"
 * figure. Toy-sized: a 6-entry table with a 3-qubit index, a 2-bit keep threshold, a 3-bit alt
 * value and 6 system qubits. The unary iteration is drawn with one accumulator qubit; the real
 * tree reuses a handful. Toffoli counts follow the textbook constructions (Babbush et al. 2018;
 * Berry et al. 2019) at this toy size, and add up to the PREPARE, SELECT and PREPARE† counts in
 * the walk-step figure.
 */

import { ALT, KEEP } from "./sim"

export type Value = "0" | "1" | "s" | "e" | "m"

export interface Wire {
  id: string
  label: string
  /** Gap before this wire, to separate registers. */
  gap?: number
}

export type Op =
  | { kind: "box"; wires: readonly string[]; label: string }
  | { kind: "measure"; wires: readonly string[] }
  | {
      kind: "toffoli"
      /** Control wires, with the bit each must be (1 = filled dot, 0 = hollow dot). */
      controls: readonly (readonly [string, 0 | 1])[]
      target: string
    }
  | { kind: "fanout"; control: string; targets: readonly string[] }
  | { kind: "pauli"; control: string; paulis: readonly (readonly [string, "X" | "Y" | "Z"])[] }
  | { kind: "swap"; control: string; pairs: readonly (readonly [string, string])[] }

export interface Step {
  ops: readonly Op[]
  caption: string
  /** Toffolis this step costs, and which part of the cost it belongs to. */
  toffolis: number
  part: string
  /** Wire values after this step. */
  set?: Readonly<Record<string, Value>>
}

export interface Box {
  key: "prepare" | "select" | "unprepare"
  name: string
  wires: readonly Wire[]
  parts: readonly string[]
  steps: readonly Step[]
}

const INDEX: Wire[] = [
  { id: "i0", label: "index₀" },
  { id: "i1", label: "index₁" },
  { id: "i2", label: "index₂" },
]
const ACC: Wire = { id: "u", label: "accum.", gap: 3 }
const OUT: Wire[] = [
  { id: "a0", label: "alt₀", gap: 3 },
  { id: "a1", label: "alt₁" },
  { id: "a2", label: "alt₂" },
  { id: "k0", label: "keep₀", gap: 3 },
  { id: "k1", label: "keep₁" },
  { id: "s0", label: "σ₀", gap: 1.5 },
  { id: "s1", label: "σ₁" },
  { id: "f", label: "flag", gap: 1.5 },
]
const PREP_WIRES = [...INDEX, ACC, ...OUT]

/** Toy table: each entry's keep threshold (2 bits) and alternative index (3 bits). */
const bit = (value: number, b: number) => (value >> b) & 1
const indexControls = (l: number) =>
  [0, 1, 2].map((b) => [`i${String(b)}`, bit(l, b) as 0 | 1] as const)
const dataTargets = (l: number) => [
  ...[0, 1].filter((b) => bit(KEEP[l] ?? 0, b) === 1).map((b) => `k${String(b)}`),
  ...[0, 1, 2].filter((b) => bit(ALT[l] ?? 0, b) === 1).map((b) => `a${String(b)}`),
]

const lookup = (l: number): Step => ({
  ops: [
    { kind: "toffoli", controls: indexControls(l), target: "u" },
    { kind: "fanout", control: "u", targets: dataTargets(l) },
  ],
  caption: `QROM, entry ${String(l)}: the accumulator lights only where the index reads ${String(l)}, and copies keep and alt for that entry into the output wires.${l === 0 ? "" : " Stepping the unary iteration on costs one Toffoli."}`,
  toffolis: l === 0 ? 0 : 1,
  part: "lookup",
  set: { u: "e", ...Object.fromEntries(dataTargets(l).map((w) => [w, "e" as const])) },
})

export const BOXES: readonly Box[] = [
  {
    key: "prepare",
    name: "PREPARE",
    wires: PREP_WIRES,
    parts: ["uniform", "lookup", "compare", "swap"],
    steps: [
      {
        ops: [],
        caption: "Everything starts at |0⟩. PREPARE uses coherent alias sampling.",
        toffolis: 0,
        part: "uniform",
      },
      {
        ops: [{ kind: "box", wires: ["i0", "i1", "i2"], label: "UNIFORM" }],
        caption:
          "Spread the index evenly over the 6 entries. With 8 it would be three Hadamards; 6 needs a small test, about one Toffoli.",
        toffolis: 1,
        part: "uniform",
        set: { i0: "s", i1: "s", i2: "s" },
      },
      {
        ops: [{ kind: "box", wires: ["s0", "s1"], label: "H" }],
        caption: "Put σ in an even superposition: a random threshold to compare against. Free.",
        toffolis: 0,
        part: "uniform",
        set: { s0: "s", s1: "s" },
      },
      ...[0, 1, 2, 3, 4, 5].map(lookup),
      {
        ops: [
          {
            kind: "box",
            wires: ["k0", "k1", "s0", "s1", "f"],
            label: "keep<σ?",
          },
        ],
        caption:
          "Compare keep with σ and write the answer to the flag: about one Toffoli per bit compared.",
        toffolis: 2,
        part: "compare",
        set: { f: "e", u: "0" },
      },
      {
        ops: [
          {
            kind: "swap",
            control: "f",
            pairs: [
              ["i0", "a0"],
              ["i1", "a1"],
              ["i2", "a2"],
            ],
          },
        ],
        caption:
          "Where the flag is set, swap the index with alt: one Toffoli per swapped bit. Now each index value l carries amplitude √(|wₗ|/λ).",
        toffolis: 3,
        part: "swap",
        set: { i0: "e", i1: "e", i2: "e" },
      },
    ],
  },
  {
    key: "select",
    name: "SELECT",
    wires: [
      { id: "c", label: "PE" },
      ...INDEX.map((w, i) => (i === 0 ? { ...w, gap: 3 } : w)),
      ACC,
      ...[0, 1, 2, 3, 4, 5].map((q) => ({
        id: `q${String(q)}`,
        label: `sys${["₀", "₁", "₂", "₃", "₄", "₅"][q] ?? ""}`,
        gap: q === 0 ? 3 : 0,
      })),
    ],
    parts: ["iteration"],
    steps: [
      {
        ops: [],
        caption:
          "SELECT walks the index values one by one (unary iteration), all controlled by the PE qubit.",
        toffolis: 0,
        part: "iteration",
        set: { c: "1", i0: "e", i1: "e", i2: "e", q0: "1", q1: "1", q2: "1" },
      },
      ...[0, 1, 2, 3, 4, 5].map((l): Step => ({
        ops: [
          {
            kind: "toffoli",
            controls: [["c", 1], ...indexControls(l)],
            target: "u",
          },
          {
            kind: "pauli",
            control: "u",
            paulis: [
              ...Array.from({ length: l }, (_, q) => [`q${String(q)}`, "Z"] as const),
              [`q${String(l)}`, "X"] as const,
            ],
          },
        ],
        caption: `Leaf ${String(l)}: the accumulator lights only if PE = 1 and index = ${String(l)}, then applies ${l === 0 ? "" : "Z…Z "}X to the system: a Majorana operator (its Y-type twin works the same way). The Paulis are free; stepping to the next leaf costs one Toffoli.`,
        toffolis: 1,
        part: "iteration",
        set: { u: "e", [`q${String(l)}`]: "e" },
      })),
    ],
  },
  {
    key: "unprepare",
    name: "PREPARE†",
    wires: PREP_WIRES,
    parts: ["swap", "compare", "measure", "fixup", "uniform"],
    steps: [
      {
        ops: [],
        caption:
          "PREPARE† runs PREPARE backwards, but erases the lookup by measurement, which costs far less. (Shown straight after PREPARE, to prove it undoes it.)",
        toffolis: 0,
        part: "swap",
        set: {
          i0: "e",
          i1: "e",
          i2: "e",
          k0: "e",
          k1: "e",
          a0: "e",
          a1: "e",
          s0: "s",
          s1: "s",
          f: "e",
        },
      },
      {
        ops: [
          {
            kind: "swap",
            control: "f",
            pairs: [
              ["i0", "a0"],
              ["i1", "a1"],
              ["i2", "a2"],
            ],
          },
        ],
        caption: "Undo the controlled swap: the same three Toffolis as before.",
        toffolis: 3,
        part: "swap",
      },
      {
        ops: [{ kind: "box", wires: ["k0", "k1", "s0", "s1", "f"], label: "keep<σ?" }],
        caption: "Run the comparator again: it clears the flag in every row.",
        toffolis: 2,
        part: "compare",
        set: { f: "0" },
      },
      {
        ops: [{ kind: "box", wires: ["s0", "s1"], label: "H" }],
        caption: "Hadamards on σ again: with the flag gone, σ is free to return to 0. Free.",
        toffolis: 0,
        part: "measure",
        set: { s0: "0", s1: "0" },
      },
      {
        ops: [{ kind: "measure", wires: ["k0", "k1", "a0", "a1", "a2"] }],
        caption:
          "Instead of running the lookup backwards, measure its outputs in the X basis. No Toffolis, but some rows pick up a minus sign.",
        toffolis: 0,
        part: "measure",
        set: { k0: "m", k1: "m", a0: "m", a1: "m", a2: "m" },
      },
      {
        ops: [{ kind: "box", wires: ["i0", "i1", "i2", "u"], label: "FIX √L" }],
        caption:
          "Fix those signs with a much smaller lookup: about √L Toffolis instead of L. With 6 entries the saving is small; for FeMoco's tables it is most of the cost.",
        toffolis: 2,
        part: "fixup",
      },
      {
        ops: [{ kind: "box", wires: ["i0", "i1", "i2"], label: "UNIF†" }],
        caption: "Undo the uniform spread: the six rows recombine and the index is back to |0⟩.",
        toffolis: 1,
        part: "uniform",
        set: { i0: "0", i1: "0", i2: "0", k0: "0", k1: "0", a0: "0", a1: "0", a2: "0" },
      },
    ],
  },
]

export const totalOf = (box: Box) => box.steps.reduce((sum, step) => sum + step.toffolis, 0)
export const partTotal = (box: Box, part: string) =>
  box.steps.filter((s) => s.part === part).reduce((sum, s) => sum + s.toffolis, 0)

/** Wire values after `step`. */
export function valuesAt(box: Box, step: number) {
  const values: Record<string, Value> = Object.fromEntries(box.wires.map((w) => [w.id, "0"]))
  for (const [index, s] of box.steps.entries()) {
    if (index > step) break
    Object.assign(values, s.set ?? {})
  }
  return values
}
