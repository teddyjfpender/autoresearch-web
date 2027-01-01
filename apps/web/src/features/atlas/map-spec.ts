import type { StackManifest } from "@/lib/stack-manifest"

/** How a map is drawn: a 900-unit-wide drafting grid shared by the rails and the stations. */
export interface MapSpec {
  manifest: StackManifest
  /** The station shown first. */
  start: string
  view: { top: number; height: number }
  positions: Readonly<Record<string, readonly [x: number, y: number]>>
  /** Painted in order, so the last rail sits on top. */
  rails: readonly { line: string; d: string }[]
  /** Where a passenger could change lines. */
  interchanges: readonly string[]
  /** Labels moved off a rail that runs below their station. */
  labels: Readonly<Record<string, "left" | "right" | "wrap">>
  notes: readonly (readonly [x: number, y: number, text: string])[]
}
