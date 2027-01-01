import { readFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"
import { gunzip } from "node:zlib"

import type { MapSpec, Place } from "@/features/console/map-spec"
import type { Atlas } from "@/vendor/proof-atlas/index"
import { network } from "@/vendor/proof-atlas/view"

import { claimsOf, type Claim, type Tour } from "./claim"
import { LINES } from "./skin"

const unpack = promisify(gunzip)

interface Point {
  x: number
  y: number
}
/**
 * The part of the viewer's drawing that has anything in it, and how much wider the page draws it. A
 * laptop has the width to spare, and the labels need it. The sides leave room for the outer labels.
 */
const CROP = { left: 92, top: 24, width: 836, height: 700, wide: 1.62, side: 125 }

const at = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`
function toward(from: Point, to: Point, distance: number) {
  const share = distance / Math.max(1e-6, Math.hypot(to.x - from.x, to.y - from.y))
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
}
/** One rail, with each of its corners turned smoothly. */
function rail(points: readonly Point[], radius = 26) {
  const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
  return points
    .map((point, index) => {
      const before = points[index - 1]
      const after = points[index + 1]
      if (before === undefined) return `M${at(point)}`
      if (after === undefined) return `L${at(point)}`
      const turn = Math.min(gap(before, point) / 2, gap(after, point) / 2, radius)
      return `L${at(toward(point, before, turn))} Q${at(point)} ${at(toward(point, after, turn))}`
    })
    .join(" ")
}

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
const around = ({ x, y }: Point, dx: number, dy = dx): Box => ({
  left: x - dx,
  right: x + dx,
  top: y - dy,
  bottom: y + dy,
})
const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/** Each side of a dot, and how a label is held there. The first four read best. */
const SIDES = [
  [22, 0, "start"],
  [-22, 0, "end"],
  [0, 27, "middle"],
  [0, -27, "middle"],
  [15, 19, "start"],
  [15, -19, "start"],
  [-15, 19, "end"],
  [-15, -19, "end"],
  [26, 12, "start"],
  [26, -12, "start"],
  [-26, 12, "end"],
  [-26, -12, "end"],
  [0, 33, "middle"],
  [0, -33, "middle"],
] as const
/** What a letter and a line of the map's own type take up, in map units. */
const LETTER = { width: 8.8, height: 20 }

/** Puts every label where it covers no dot, no other label and as little of the rails as it can. */
function placeLabels(
  stops: readonly (Point & { id: string; label: string })[],
  rails: readonly (readonly Point[])[],
) {
  const dots = stops.map((stop) => around(stop, 17))
  const track = rails.flatMap((points) =>
    points.flatMap((point, index) => {
      const before = points[index - 1] ?? point
      const steps = Math.ceil(Math.hypot(point.x - before.x, point.y - before.y) / 8)
      return Array.from({ length: steps }, (_, step) => around(toward(before, point, step * 8), 7))
    }),
  )
  const options = stops.map((stop, own) => {
    const half = (stop.label.length * LETTER.width) / 2
    return SIDES.map(([dx, dy, anchor], index) => {
      const middle = { x: stop.x + dx + Math.sign(dx) * half, y: stop.y + dy }
      const box = around(middle, half, LETTER.height / 2)
      const overDots = dots.reduce((sum, dot, i) => sum + (i === own ? 0 : shared(box, dot)), 0)
      const overRails = track.reduce((sum, part) => sum + shared(box, part), 0)
      return { place: { dx, dy, anchor }, box, cost: index * 20 + overDots * 20 + overRails * 4 }
    })
  })
  const chosen = options.map((choices) => choices[0])
  // Each label in turn takes its best place among the others, until they have all settled.
  for (let round = 0; round < 8; round++)
    for (const [own, choices] of options.entries()) {
      const costs = choices.map(({ box, cost }) =>
        chosen.reduce(
          (sum, other, i) =>
            sum + (i === own || other === undefined ? 0 : shared(box, other.box) * 20),
          cost,
        ),
      )
      chosen[own] = choices[costs.indexOf(Math.min(...costs))]
    }
  return Object.fromEntries(
    stops.flatMap(({ id }, index): [string, Place][] => {
      const place = chosen[index]?.place
      return place === undefined ? [] : [[id, place]]
    }),
  )
}

export interface ProofMap {
  map: MapSpec
  /** The claims on the map. The rest arrive with the viewer. */
  claims: Readonly<Record<string, Claim>>
  /** Labels of claims that are not on the map. */
  labels: Readonly<Record<string, string>>
  tours: readonly Tour[]
}

/** Draws the map from the published atlas, so the two cannot drift apart. */
export async function proofMap(): Promise<ProofMap> {
  const file = await readFile(path.join(process.cwd(), "public/proofs/atlas.json.gz"))
  const atlas = JSON.parse((await unpack(file)).toString()) as Atlas
  const { stations, tracks } = network(atlas.lines, "circle")
  const shift = ({ x, y }: Point) => ({
    x: (x - CROP.left) * CROP.wide + CROP.side,
    y: y - CROP.top,
  })
  const stops = stations.map(({ id, label, ...point }) => ({ id, label, ...shift(point) }))
  const rails = tracks.map(({ points }) => points.map((point) => shift(point)))
  const claimOf = claimsOf(atlas)
  const claims = Object.fromEntries(
    stations.flatMap(({ id }) => {
      const claim = claimOf(id)
      return claim === undefined ? [] : [[id, claim]]
    }),
  )
  const colors: Readonly<Record<string, string>> = LINES
  return {
    map: {
      title: "Proof atlas",
      manifest: {
        tracks: atlas.lines.map(({ title, color, stops }) => ({
          name: title,
          color: `var(${colors[color.slice(1)] ?? "--ar-fg"})`,
          steps: stops.map(({ id }) => id),
        })),
        nodes: Object.fromEntries(
          Object.entries(claims).map(([id, { label, kind, name, text }]) => [
            id,
            [label, kind, name, text],
          ]),
        ),
      },
      caption: "Open a claim to read it, try its example and trace its proof. Lines group topics.",
      start: atlas.lines[0]?.stops[4]?.id ?? "",
      view: { top: 0, height: CROP.height, width: CROP.width * CROP.wide + 2 * CROP.side },
      positions: Object.fromEntries(stops.map(({ id, x, y }) => [id, [x, y]])),
      rails: rails.map((points, index) => ({
        line: atlas.lines[index]?.title ?? "",
        d: rail(points),
      })),
      interchanges: [],
      labels: {},
      places: placeLabels(stops, rails),
      notes: [],
    },
    claims,
    labels: Object.fromEntries((atlas.notes ?? []).map(({ id, label }) => [id, label])),
    tours: (atlas.tours ?? []).map(({ title, steps }) => ({
      title,
      steps: steps.map(({ id }) => id),
    })),
  }
}
