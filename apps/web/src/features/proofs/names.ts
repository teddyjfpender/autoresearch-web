import { useEffect, useSyncExternalStore } from "react"

/** What a name in a claim stands for: its source where that is public, and otherwise its type. */
export interface Meaning {
  name: string
  kind: string
  doc: string
  source?: string
  signature?: string
  url?: string
}

const FILE = "/proofs/names.json"
let names: Readonly<Record<string, Meaning>> | null = null
let hasFailed = false
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function load() {
  loading ??= fetch(FILE)
    .then(async (response) => {
      if (!response.ok) throw new Error(`No file at ${FILE}`)
      names = (await response.json()) as Readonly<Record<string, Meaning>>
      hasFailed = false
    })
    .catch((error: unknown) => {
      console.error(error)
      hasFailed = true
      loading = null
    })
    .finally(() => {
      for (const listener of listeners) listener()
    })
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The names arrive after the claim, which can be read without them. */
export function useNames(isWanted: boolean) {
  useEffect(() => {
    if (isWanted) load()
  }, [isWanted])
  return {
    names: useSyncExternalStore(
      subscribe,
      () => names,
      () => null,
    ),
    hasFailed: useSyncExternalStore(
      subscribe,
      () => hasFailed,
      () => false,
    ),
  }
}
