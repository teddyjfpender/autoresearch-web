/**
 * An exact simulation of the toy PREPARE, SELECT and PREPARE† circuits, as a sparse state vector:
 * one row per basis state with a nonzero amplitude. Every step applies the real operation to
 * every row at once, and the inspector shows the rows. This is what a simulator would show; a
 * real device never lets you look.
 *
 * Registers: PE control c (1 bit), index i (3), alt (3), keep (2), σ (2), flag f (1), and a
 * 6-qubit system slice. The table implements coherent alias sampling exactly: entry l is kept
 * when σ < keep_l and otherwise replaced by alt_l, so the index ends up with probability
 * w_l/λ for the weights below.
 */

export const ENTRIES = 6
/** Keep thresholds (out of 4) and alternatives for each entry of the toy table. */
export const KEEP = [3, 2, 1, 3, 1, 2] as const
export const ALT = [3, 0, 0, 0, 0, 3] as const
export const SYS_BITS = 6
export const SYS_START = 0b000111

/** The weights this table encodes: w_l ∝ keep_l + Σ_{alt_j = l} (4 − keep_j). */
export const TARGET = (() => {
  const p = Array.from({ length: ENTRIES }, () => 0)
  for (let l = 0; l < ENTRIES; l++) {
    p[l] = (p[l] ?? 0) + (KEEP[l] ?? 0) / 4 / ENTRIES
    const alt = ALT[l] ?? 0
    p[alt] = (p[alt] ?? 0) + (4 - (KEEP[l] ?? 0)) / 4 / ENTRIES
  }
  return p
})()

export interface Regs {
  c: number
  i: number
  alt: number
  keep: number
  s: number
  f: number
  sys: number
}
export type RegName = keyof Regs

export interface Row {
  id: string
  regs: Regs
  amp: number
}

export interface Snapshot {
  rows: Row[]
  /** One line, debugger-style: what the step did to every row. */
  what: string
}

const keyOf = (r: Regs) =>
  `${String(r.c)}|${String(r.i)}|${String(r.alt)}|${String(r.keep)}|${String(r.s)}|${String(r.f)}|${String(r.sys)}`
const popcount = (n: number) => {
  let count = 0
  for (let v = n; v > 0; v >>= 1) count += v & 1
  return count
}

/** Merge rows that landed on the same basis state, and drop ones that cancelled. */
function merge(rows: Row[]): Row[] {
  const out = new Map<string, Row>()
  for (const row of rows) {
    const key = keyOf(row.regs)
    const seen = out.get(key)
    if (seen) seen.amp += row.amp
    else out.set(key, { ...row, regs: { ...row.regs } })
  }
  return [...out.values()].filter((row) => Math.abs(row.amp) > 1e-9)
}

const normalise = (rows: Row[]) => {
  const norm = Math.sqrt(rows.reduce((sum, r) => sum + r.amp * r.amp, 0))
  return rows.map((r) => ({ ...r, amp: r.amp / norm }))
}

const map = (
  rows: Row[],
  f: (regs: Regs) => Partial<Regs> | null,
  sign?: (regs: Regs) => number,
) => {
  let touched = 0
  const out = rows.map((row) => {
    const change = f(row.regs)
    const s = sign ? sign(row.regs) : 1
    if (change || s !== 1) touched++
    return { ...row, regs: { ...row.regs, ...(change ?? {}) }, amp: row.amp * s }
  })
  return { rows: merge(out), touched }
}

const hadamard2 = (rows: Row[]) =>
  merge(
    rows.flatMap((row) =>
      [0, 1, 2, 3].map((s) => ({
        id: `${row.id}.${String(s)}`,
        regs: { ...row.regs, s },
        amp: (row.amp * (popcount(row.regs.s & s) % 2 === 0 ? 1 : -1)) / 2,
      })),
    ),
  )

const uniform = (rows: Row[]) =>
  merge(
    rows.flatMap((row) =>
      Array.from({ length: ENTRIES }, (_, l) => ({
        id: `${row.id}.${String(l)}`,
        regs: { ...row.regs, i: l },
        amp: row.amp / Math.sqrt(ENTRIES),
      })),
    ),
  )

/** The inverse of `uniform` on the part of the state it can reach. */
const unUniform = (rows: Row[]) => {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const key = keyOf({ ...row.regs, i: 0 })
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  return merge(
    [...groups.values()].map((group) => {
      const first = group[0] ?? START
      const parent = first.id.split(".").slice(0, -1).join(".")
      return {
        id: parent === "" ? first.id : parent,
        regs: { ...first.regs, i: 0 },
        amp: group.reduce((sum, r) => sum + r.amp, 0) / Math.sqrt(ENTRIES),
      }
    }),
  )
}

const bits = (value: number, width: number) => value.toString(2).padStart(width, "0")
const START: Row = {
  id: "r",
  regs: { c: 1, i: 0, alt: 0, keep: 0, s: 0, f: 0, sys: SYS_START },
  amp: 1,
}

/** X-basis measurement outcomes used by PREPARE† (a real run would get random ones). */
export const OUTCOME = { keep: 0b01, alt: 0b010 }

type Program = ((rows: Row[]) => Snapshot)[]

export const PREPARE_PROGRAM: Program = [
  (rows) => ({ rows, what: "start: one row, every register 0" }),
  (rows) => {
    const out = uniform(rows)
    return {
      rows: out,
      what: `index ← each of 0…5 at once: 1 row fans out to ${String(out.length)}, amplitude 1/√6 each`,
    }
  },
  (rows) => {
    const out = hadamard2(rows)
    return {
      rows: out,
      what: `σ ← each of 0…3 at once: every row splits in 4 → ${String(out.length)} rows`,
    }
  },
  ...Array.from({ length: ENTRIES }, (_, l) => (rows: Row[]) => {
    const { rows: out, touched } = map(rows, (r) =>
      r.i === l ? { keep: r.keep ^ (KEEP[l] ?? 0), alt: r.alt ^ (ALT[l] ?? 0) } : null,
    )
    return {
      rows: out,
      what: `for rows where index = ${String(l)}: keep ← ${String(KEEP[l])}, alt ← ${String(ALT[l])}   (${String(touched)} rows written, the rest untouched)`,
    }
  }),
  (rows) => {
    const { rows: out } = map(rows, (r) => ({ f: r.f ^ (r.s >= r.keep ? 1 : 0) }))
    const set = out.filter((r) => r.regs.f === 1).length
    return {
      rows: out,
      what: `for every row: flag ← 1 if σ ≥ keep   (${String(set)} of ${String(out.length)} rows flagged)`,
    }
  },
  (rows) => {
    const { rows: out, touched } = map(rows, (r) => (r.f === 1 ? { i: r.alt, alt: r.i } : null))
    return {
      rows: out,
      what: `for rows where flag = 1: swap(index, alt)   (${String(touched)} rows rerouted to their alternative)`,
    }
  },
]

export const AFTER_PREPARE = PREPARE_PROGRAM.reduce<Row[]>((rows, step) => step(rows).rows, [START])

export const SELECT_PROGRAM: Program = [
  (rows) => ({
    rows,
    what: `start from PREPARE's ${String(rows.length)} rows; PE = 1, system = ${bits(SYS_START, SYS_BITS)}`,
  }),
  ...Array.from({ length: ENTRIES }, (_, l) => (rows: Row[]) => {
    const mask = (1 << l) - 1
    let flips = 0
    const { rows: out, touched } = map(
      rows,
      (r) => (r.c === 1 && r.i === l ? { sys: r.sys ^ (1 << l) } : null),
      (r) => {
        const s = r.c === 1 && r.i === l && popcount(r.sys & mask) % 2 === 1 ? -1 : 1
        if (s < 0) flips++
        return s
      },
    )
    const z = l === 0 ? "" : `Z${l === 1 ? "₀" : `₀…Z${"₀₁₂₃₄₅"[l - 1] ?? ""}`}·`
    return {
      rows: out,
      what: `for rows where PE = 1 and index = ${String(l)}: system ← ${z}X${"₀₁₂₃₄₅"[l] ?? ""}·system   (${String(touched)} rows: bit ${String(l)} flipped${flips > 0 ? `, sign × −1 where an odd number of lower bits were 1` : ""})`,
    }
  }),
]

export const UNPREPARE_PROGRAM: Program = [
  (rows) => ({
    rows,
    what: `start from PREPARE's ${String(rows.length)} rows (no SELECT in between, to show PREPARE† undoes PREPARE)`,
  }),
  (rows) => {
    const { rows: out, touched } = map(rows, (r) => (r.f === 1 ? { i: r.alt, alt: r.i } : null))
    return {
      rows: out,
      what: `for rows where flag = 1: swap(index, alt) again   (${String(touched)} rows routed back)`,
    }
  },
  (rows) => {
    const { rows: out } = map(rows, (r) => ({ f: r.f ^ (r.s >= r.keep ? 1 : 0) }))
    return {
      rows: out,
      what: "for every row: flag ← flag ⊕ (σ ≥ keep)   → flag is 0 in every row again",
    }
  },
  (rows) => {
    const out = hadamard2(rows)
    return {
      rows: out,
      what: `σ ← H·σ: the four σ-branches of each row recombine → ${String(out.length)} rows`,
    }
  },
  (rows) => {
    const out = normalise(
      merge(
        rows.map((r) => ({
          ...r,
          regs: { ...r.regs, keep: 0, alt: 0 },
          amp:
            (popcount(r.regs.keep & OUTCOME.keep) + popcount(r.regs.alt & OUTCOME.alt)) % 2 === 0
              ? r.amp
              : -r.amp,
        })),
      ),
    )
    const negative = out.filter((r) => r.amp < 0).length
    return {
      rows: out,
      what: `measure keep, alt in the X basis → outcome keep=${bits(OUTCOME.keep, 2)}, alt=${bits(OUTCOME.alt, 3)}: registers cleared, but ${String(negative)} rows picked up a − sign`,
    }
  },
  (rows) => {
    const { rows: out, touched } = map(
      rows,
      () => null,
      (r) =>
        (popcount((KEEP[r.i] ?? 0) & OUTCOME.keep) + popcount((ALT[r.i] ?? 0) & OUTCOME.alt)) %
          2 ===
        1
          ? -1
          : 1,
    )
    return {
      rows: out,
      what: `phase fixup: for rows where the lookup data would have met the outcome, sign × −1   (${String(touched)} rows fixed)`,
    }
  },
  (rows) => {
    const out = unUniform(rows)
    return {
      rows: out,
      what: `index ← UNIFORM†·index: the ${String(rows.length)} rows recombine → ${String(out.length)} row, back to all zeros`,
    }
  },
]

function run(program: Program, start: Row[]): Snapshot[] {
  const out: Snapshot[] = []
  let rows = start
  for (const step of program) {
    const snap = step(rows)
    out.push(snap)
    rows = snap.rows
  }
  return out
}

export const SNAPSHOTS = {
  prepare: run(PREPARE_PROGRAM, [START]),
  select: run(SELECT_PROGRAM, AFTER_PREPARE),
  unprepare: run(UNPREPARE_PROGRAM, AFTER_PREPARE),
}

/** Probability of each index value in a snapshot. */
export const indexMarginal = (rows: readonly Row[]) => {
  const p = Array.from({ length: 8 }, () => 0)
  for (const r of rows) p[r.regs.i] = (p[r.regs.i] ?? 0) + r.amp * r.amp
  return p
}

/** Invariants the drawing relies on; throws if the simulation is wrong. */
export function checkInvariants() {
  for (const [name, snaps] of Object.entries(SNAPSHOTS)) {
    for (const [k, snap] of snaps.entries()) {
      const norm = snap.rows.reduce((sum, r) => sum + r.amp * r.amp, 0)
      if (Math.abs(norm - 1) > 1e-9)
        throw new Error(`${name} step ${String(k)}: norm ${String(norm)}`)
    }
  }
  const marginal = indexMarginal(AFTER_PREPARE)
  for (let l = 0; l < ENTRIES; l++) {
    if (Math.abs((marginal[l] ?? 0) - (TARGET[l] ?? 0)) > 1e-9)
      throw new Error(`index ${String(l)} off target`)
  }
  const last = SNAPSHOTS.unprepare.at(-1)?.rows ?? []
  const only = last[0]
  if (
    last.length !== 1 ||
    !only ||
    Math.abs(only.amp - 1) > 1e-9 ||
    keyOf(only.regs) !== keyOf(START.regs)
  ) {
    throw new Error("PREPARE† did not return PREPARE's output to |0⟩")
  }
  return true
}
