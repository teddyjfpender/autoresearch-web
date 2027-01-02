import "server-only"

import maths from "@/data/content/proof-maths.json"

import type { Formulas, Line, Part } from "./formulas"
import { drawTex, sayTex } from "./tex"

interface Claim {
  statement: readonly { part: string; tex: string }[]
  where: readonly string[]
  /** Only for a proof that is public. */
  steps?: readonly { from: number; lines: readonly string[] }[]
}
const claims: Readonly<Record<string, Claim>> = maths.claims
const definitions: Readonly<
  Record<string, { tex: string; text: string; names: readonly string[] }>
> = maths.definitions

/** What the page knows of a claim's formulas before they come, so that nothing moves when they do. */
export interface Room {
  parts: readonly Part[]
  signs: number
  /** How many formulas each step of the proof has, by its first line. */
  steps: Readonly<Record<number, number>>
}

const claimOf = (id: string) => {
  const claim = claims[id]
  if (claim === undefined) throw new Error(`No formulas for ${id}`)
  return claim
}
const draw = (tex: string): Line => ({ html: drawTex(tex, maths.macros), say: sayTex(tex) })

export const withMaths = Object.keys(claims)

export function roomFor(id: string): Room {
  const { statement, where, steps = [] } = claimOf(id)
  return {
    parts: statement.map(({ part }) => part as Part),
    signs: where.length,
    steps: Object.fromEntries(steps.map(({ from, lines }) => [from, lines.length])),
  }
}

/** Every formula of a claim, drawn ahead of time so that the browser needs nothing to draw it with. */
export function formulasOf(id: string): Formulas {
  const { statement, where, steps = [] } = claimOf(id)
  return {
    statement: statement.map(({ part, tex }) => ({ part: part as Part, ...draw(tex) })),
    where: where.map((key) => {
      const sign = definitions[key]
      if (sign === undefined) throw new Error(`No sign ${key}`)
      return { ...draw(sign.tex), text: sign.text, names: sign.names }
    }),
    steps: Object.fromEntries(steps.map(({ from, lines }) => [from, lines.map(draw)])),
  }
}
