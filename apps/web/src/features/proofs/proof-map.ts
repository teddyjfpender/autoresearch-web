import { readFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"
import { gunzip } from "node:zlib"

import course from "@/data/content/proof-course.json"
import type { MapSpec, PhoneSheet, Place } from "@/features/console/map-spec"
import type { Atlas } from "@/vendor/proof-atlas/index"

import { claimsOf, type Claim, type Tour } from "./claim"
import { LINES } from "./skin"

const unpack = promisify(gunzip)

/** The lines in the order that the course reaches them, which is how a phone lists them. */
function inOrder(lines: Atlas["lines"]) {
  const order = course.parts.flatMap(({ claims }) => claims)
  const first = ({ stops }: Atlas["lines"][number]) =>
    Math.min(...stops.map(({ id }) => order.indexOf(id)).filter((at) => at !== -1))
  return lines.toSorted((a, b) => first(a) - first(b))
}

interface Point {
  x: number
  y: number
}
/** Every line runs clockwise round its own eighth of the outer ring, and then turns in. */
const EIGHTH = 45
const OUTER_STOPS = [6.5, 21, 35.5]
/** The map is rings about one centre. On the wide one, the sides leave room for labels. */
interface Plan {
  middle: Point
  rings: { outer: number; middle: number; inner: number }
  /** The ring each line turns in to, and how far round it from there the line's other stops are. */
  turns: readonly { ring: "middle" | "inner"; stops: readonly number[] }[]
  /** How much of a rail each of its corners takes up. */
  corner: number
}
const WIDE: Plan = {
  middle: { x: 525, y: 366 },
  rings: { outer: 340, middle: 250, inner: 140 },
  turns: [
    { ring: "inner", stops: [17, 48, 76] },
    { ring: "middle", stops: [23, 55, 77] },
    { ring: "inner", stops: [36, 56, 76] },
    { ring: "middle", stops: [14, 32, 77] },
    { ring: "inner", stops: [25, 44, 62] },
    { ring: "middle", stops: [20, 55, 77] },
    { ring: "inner", stops: [15, 31, 53] },
    { ring: "middle", stops: [13, 67, 77] },
  ],
  corner: 24,
}
/** A finger needs the stops evenly apart, and no name decides where they stand. */
const PHONE: Plan = {
  middle: { x: 170, y: 170 },
  rings: { outer: 157, middle: 118, inner: 80 },
  turns: [0, 1, 2, 3].flatMap(() => [
    { ring: "inner" as const, stops: [18, 46, 74] },
    { ring: "middle" as const, stops: [22, 60, 79] },
  ]),
  corner: 13,
}

const radians = (degrees: number) => (degrees * Math.PI) / 180
/** A point on a ring, by its angle clockwise from the top. */
const from = (middle: Point, ring: number, angle: number): Point => ({
  x: middle.x + ring * Math.sin(radians(angle)),
  y: middle.y - ring * Math.cos(radians(angle)),
})
const at = ({ x, y }: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`

/** One line: its stops, its rail, and points along the rail for the labels to keep clear of. */
function route({ middle, rings, turns, corner }: Plan, index: number) {
  const turn = turns[index]
  if (turn === undefined) throw new Error("The proof map has no place for another line.")
  const { outer } = rings
  const ring = rings[turn.ring]
  const on = (radius: number, angle: number) => from(middle, radius, angle)
  const start = index * EIGHTH
  const spoke = start + EIGHTH
  const stops = [
    ...OUTER_STOPS.map((angle) => on(outer, start + angle)),
    ...turn.stops.map((angle) => on(ring, spoke + angle)),
  ]
  const first = start + Math.min(...OUTER_STOPS)
  const last = spoke + Math.max(...turn.stops)
  const arc = (radius: number, angle: number) =>
    `A${String(radius)} ${String(radius)} 0 0 1 ${at(on(radius, angle))}`
  // A corner is pulled to where the spoke meets the ring's tangent, so it joins both without a kink.
  const bend = (radius: number) => Math.atan(corner / radius)
  const pull = (radius: number) => at(on(radius / Math.cos(bend(radius)), spoke))
  const trim = (radius: number) => (bend(radius) * 180) / Math.PI
  const d = [
    `M${at(on(outer, first))}`,
    arc(outer, spoke - trim(outer)),
    `Q${pull(outer)} ${at(on(outer - corner, spoke))}`,
    `L${at(on(ring + corner, spoke))}`,
    `Q${pull(ring)} ${at(on(ring, spoke + trim(ring)))}`,
    arc(ring, last),
  ].join(" ")
  const along = (from: number, to: number, step: number, point: (value: number) => Point) =>
    Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => point(from + i * step))
  const track = [
    ...along(first, spoke, 1.5, (angle) => on(outer, angle)),
    ...along(ring, outer, 8, (radius) => on(radius, spoke)),
    ...along(spoke, last, 3, (angle) => on(ring, angle)),
  ]
  return { stops, d, track }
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

/** Where a label may stand by a dot on the right of the map, best first. The left is its mirror. */
const SIDES = [
  [21, 0],
  [20, -9],
  [20, 9],
  [-21, 0],
  [0, -25],
  [0, 25],
  [14, -18],
  [14, 18],
  [10, -23],
  [10, 23],
  [-14, -18],
  [-14, 18],
  [-20, -9],
  [-20, 9],
] as const
/** What a letter and a line of the map's own type take up, in map units. */
const LETTER = { width: 8.8, height: 21 }

/** Puts every label where it covers no dot, no other label and as little of the rails as it can. */
function placeLabels(
  stops: readonly (Point & { id: string; label: string })[],
  track: readonly Point[],
) {
  const dots = stops.map((stop) => around(stop, 14))
  const rails = track.map((point) => around(point, 7))
  const options = stops.map((stop, own) => {
    const half = (stop.label.length * LETTER.width) / 2
    return SIDES.map(([out, dy], index) => {
      const dx = stop.x < WIDE.middle.x ? -out : out
      const middle = { x: stop.x + dx + Math.sign(dx) * half, y: stop.y + dy }
      const box = around(middle, half + 2, LETTER.height / 2)
      const anchor = dx === 0 ? "middle" : dx > 0 ? "start" : "end"
      const overDots = dots.reduce((sum, dot, i) => sum + (i === own ? 0 : shared(box, dot)), 0)
      const overRails = rails.reduce((sum, part) => sum + shared(box, part), 0)
      const place: Place = { dx, dy, anchor }
      return { place, box, cost: index * 8 + overDots * 20 + overRails * 6 }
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
  const drawn = (plan: Plan) =>
    atlas.lines.map((line, index) => {
      const { stops, ...rail } = route(plan, index)
      if (stops.length !== line.stops.length)
        throw new Error(`${line.title} does not fit its rail.`)
      return { line: line.title, ...rail, stops }
    })
  const routes = drawn(WIDE)
  const stops = atlas.lines.flatMap((line, index) =>
    line.stops.flatMap(({ id, label }, stop) => {
      const point = routes[index]?.stops[stop]
      return point === undefined ? [] : [{ id, label, ...point }]
    }),
  )
  const small = drawn(PHONE)
  const spots = atlas.lines.flatMap((line, index) =>
    line.stops.flatMap(({ id }, stop): [string, Point][] => {
      const point = small[index]?.stops[stop]
      return point === undefined ? [] : [[id, point]]
    }),
  )
  const phone: PhoneSheet = {
    view: { top: 0, height: PHONE.middle.y * 2, width: PHONE.middle.x * 2 },
    rings: Object.values(PHONE.rings),
    positions: Object.fromEntries(spots.map(([id, { x, y }]) => [id, [x, y]])),
    rails: small.map(({ line, d }) => ({ line, d })),
    // The name of the marked stop stands in the middle, wherever its dot is.
    places: Object.fromEntries(
      spots.map(([id, { x, y }]) => [id, { dx: PHONE.middle.x - x, dy: PHONE.middle.y - y }]),
    ),
    lines: Object.fromEntries(
      atlas.lines.map(({ title }) => [title, [PHONE.middle.x, PHONE.middle.y - 25]]),
    ),
    notes: [],
    hub: true,
  }
  const claimOf = claimsOf(atlas)
  const claims = Object.fromEntries(
    stops.flatMap(({ id }) => {
      const claim = claimOf(id)
      return claim === undefined ? [] : [[id, claim]]
    }),
  )
  const colors: Readonly<Record<string, string>> = LINES
  return {
    map: {
      title: "Proof atlas",
      manifest: {
        tracks: inOrder(atlas.lines).map(({ title, color, stops }) => ({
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
      start: course.parts[0]?.claims[0] ?? "",
      view: { top: 0, height: WIDE.middle.y * 2, width: WIDE.middle.x * 2 },
      rings: Object.values(WIDE.rings),
      positions: Object.fromEntries(stops.map(({ id, x, y }) => [id, [x, y]])),
      rails: routes.map(({ line, d }) => ({ line, d })),
      interchanges: [],
      labels: {},
      places: placeLabels(
        stops,
        routes.flatMap(({ track }) => track),
      ),
      notes: [],
      phone,
    },
    claims,
    labels: Object.fromEntries((atlas.notes ?? []).map(({ id, label }) => [id, label])),
    tours: (atlas.tours ?? []).map(({ title, intro, steps }) => ({
      title,
      intro,
      steps: steps.map(({ id }) => id),
      whys: steps.map(({ why }) => why),
    })),
  }
}
