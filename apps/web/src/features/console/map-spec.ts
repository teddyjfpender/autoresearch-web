import type { StackManifest } from "@/lib/stack-manifest"

/** A label set by hand: how far it stands from its dot, in map units, and which end is held there. */
export interface Place {
  dx: number
  dy: number
  anchor?: "start" | "middle" | "end"
}

/** How a map is drawn: one drafting grid shared by the rails and the stations. */
export interface MapSpec {
  /** What the browser calls the page while no station is open. */
  title: string
  manifest: Pick<StackManifest, "tracks" | "nodes">
  /** How to read the map. */
  caption: string
  /** The station the map marks until another is opened. */
  start: string
  view: { top: number; height: number; width?: number }
  /** Circles about the middle of the view, drawn faintly under the rails that follow them. */
  rings?: readonly number[]
  positions: Readonly<Record<string, readonly [x: number, y: number]>>
  /** Painted in order, so the last rail sits on top. */
  rails: readonly { line: string; d: string }[]
  /** Where a passenger could change lines. */
  interchanges: readonly string[]
  /** Labels moved off a rail that runs below their station. */
  labels: Readonly<Record<string, "left" | "right" | "wrap">>
  /** Labels that none of those would clear. */
  places?: Readonly<Record<string, Place>>
  notes: readonly (readonly [x: number, y: number, text: string])[]
}

export const widthOf = ({ view }: MapSpec) => view.width ?? 900

/** The station an address may name, or null for anything else. */
export const stationOf = ({ manifest }: MapSpec, id: string) =>
  Object.hasOwn(manifest.nodes, id) ? id : null

/** A station can be on two lines. The later one is its own. */
export const trackOf = ({ manifest }: MapSpec, id: string) =>
  manifest.tracks.findLast((track) => track.steps.includes(id))

/** What a station's own frame takes from the map: its name, its marks and the stop after it. */
export function stopOn(map: MapSpec, id: string) {
  const { tracks, nodes } = map.manifest
  const name = (stop: string) => nodes[stop]?.[0] ?? stop
  const own = trackOf(map, id) ?? tracks[0]
  // Where its own line ends but another carries on, the way ahead is along that one.
  const line = tracks.findLast(({ steps }) => steps.includes(id) && steps.at(-1) !== id) ?? own
  const ahead = line?.steps[line.steps.indexOf(id) + 1]
  // At the end of a line, the next stop is the first one of the line after it.
  const other = tracks[(tracks.findIndex((track) => track === line) + 1) % tracks.length]
  const next = ahead ?? other?.steps.find((step) => step !== id) ?? id
  return {
    id,
    name: name(id),
    role: nodes[id]?.[3] ?? "",
    color: own?.color,
    interchange: map.interchanges.includes(id),
    next: {
      id: next,
      label: `Next on ${(ahead === undefined ? other : line)?.name ?? ""}`,
      name: name(next),
    },
  }
}
