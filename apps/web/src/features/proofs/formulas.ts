import { useEffect, useSyncExternalStore } from "react"

import { fileName } from "./claim"

/** The values, what is given about them, and what then holds. */
export type Part = "let" | "given" | "then"

/** A formula, drawn already, and the same in words for a screen reader. */
export interface Line {
  html: string
  say: string
}
export interface Sign extends Line {
  text: string
  /** The declarations that it explains. */
  names: readonly string[]
}
/** The formulas of one claim. */
export interface Formulas {
  statement: readonly (Line & { part: Part })[]
  where: readonly Sign[]
  /** Those of each step of its proof, by the first line of the step. */
  steps: Readonly<Record<number, readonly Line[]>>
}

/** An address on this site, which a subdomain has as well. */
const fileOf = (id: string) => `/starknet/proofs/maths/${encodeURIComponent(fileName(id))}`

/** Null for a claim whose file did not come. */
const known = new Map<string, Formulas | null>()
const loading = new Set<string>()
const listeners = new Set<() => void>()

async function load(id: string) {
  if (loading.has(id) || known.get(id) != null) return
  loading.add(id)
  try {
    const response = await fetch(fileOf(id))
    if (!response.ok) throw new Error(`No file at ${fileOf(id)}`)
    known.set(id, (await response.json()) as Formulas)
  } catch (error) {
    console.error(error)
    known.set(id, null)
  }
  loading.delete(id)
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The formulas of a claim, once they are there, and null if they cannot be had. Then `next` is made ready. */
export function useFormulas(id: string | undefined, next: string | undefined) {
  const formulas = useSyncExternalStore(
    subscribe,
    () => known.get(id ?? ""),
    () => known.get(""),
  )
  useEffect(() => {
    if (id !== undefined) void load(id)
  }, [id])
  const isThere = formulas != null
  useEffect(() => {
    if (!isThere || next === undefined) return
    const later = window.setTimeout(() => void load(next), 1500)
    return () => {
      window.clearTimeout(later)
    }
  }, [isThere, next])
  return formulas
}
