/* eslint-disable @eslint-react/no-array-index-key -- part lists are fixed and never reordered */
/**
 * Precise isometric objects for the four areas, built with the Anatomy kit (src/features/iso).
 * Each builder draws one object around a world origin, in painter's order, so the same objects
 * can stand alone or share one bench in the notebook composition.
 */
import type { ReactNode } from "react"

import { Dots, Line, Solid } from "@/features/iso/draw"
import {
  cameraOf,
  corners,
  cylinder,
  depthOf,
  dotGrid,
  extrude,
  haloOf,
  insetPlan,
  iso,
  knurl,
  lineOnTop,
  planOutline,
  ring,
  sideArc,
  sideSeam,
  slabOf,
  topTicks,
  type Plane,
  type Plan,
  type Point3,
  type Projection,
} from "@/features/iso/iso-kit"

export type Origin = readonly [number, number]

const shiftPlan = (plan: Plan, [ox, oy]: Origin): Plan => ({
  ...plan,
  x: plan.x + ox,
  y: plan.y + oy,
})

/** A rectangle of length `len` and width `w`, centred at (cx, cy) and turned by `angle`. */
function bar(cx: number, cy: number, angle: number, len: number, w: number): Plane[] {
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const vx = -uy
  const vy = ux
  return [
    [cx - (ux * len) / 2 - (vx * w) / 2, cy - (uy * len) / 2 - (vy * w) / 2],
    [cx + (ux * len) / 2 - (vx * w) / 2, cy + (uy * len) / 2 - (vy * w) / 2],
    [cx + (ux * len) / 2 + (vx * w) / 2, cy + (uy * len) / 2 + (vy * w) / 2],
    [cx - (ux * len) / 2 + (vx * w) / 2, cy - (uy * len) / 2 + (vy * w) / 2],
  ]
}

function basePlate(P: Projection, plan: Plan, h = 6) {
  return (
    <g>
      <path className="iso-halo" d={haloOf(plan, -h, h, P)} />
      <Solid
        paths={slabOf(plan, -h, h, P, 8, 1.2)}
        tone="mid"
        inner={sideSeam(plan, -h + 2, P, 8)}
      />
      <Line d={planOutline(insetPlan(plan, 4), 0, P)} tone="faint" />
      <Line
        d={corners(plan, 8)
          .map(([x, y]) => ring(x, y, 1.7, 0, P, 14))
          .join("")}
        tone="lo"
      />
      <Dots points={corners(plan, 8).map(([x, y]) => iso([x, y, 0], P))} size={0.55} tone="mid" />
    </g>
  )
}

// ---------------------------------------------------------------- chips: a die in a test socket

export const CHIPS_BOUNDS: Point3[] = [
  [-72, -72, -6],
  [72, 72, -6],
  [72, -72, -6],
  [-72, 72, -6],
  [-72, -72, 14],
  [72, 72, 14],
]

export function chips(P: Projection, o: Origin = [0, 0]): ReactNode {
  const [ox, oy] = o
  const board: Plan = shiftPlan({ x: -70, y: -70, w: 140, d: 140, r: 6 }, o)
  const FRAME = 48
  const BAR = 9
  const frame = {
    back: shiftPlan({ x: -FRAME, y: -FRAME, w: FRAME * 2, d: BAR, r: 1 }, o),
    left: shiftPlan({ x: -FRAME, y: -FRAME + BAR, w: BAR, d: FRAME * 2 - BAR * 2, r: 0.6 }, o),
    right: shiftPlan(
      { x: FRAME - BAR, y: -FRAME + BAR, w: BAR, d: FRAME * 2 - BAR * 2, r: 0.6 },
      o,
    ),
    front: shiftPlan({ x: -FRAME, y: FRAME - BAR, w: FRAME * 2, d: BAR, r: 1 }, o),
  }
  const substrate = shiftPlan({ x: -36, y: -36, w: 72, d: 72, r: 1.5 }, o)
  const die = shiftPlan({ x: -29, y: -29, w: 58, d: 58, r: 1 }, o)
  const N = 6
  const CELL = 8.2
  const GAP = 1.3
  const start = -((N * CELL + (N - 1) * GAP) / 2)
  const cores = Array.from({ length: N * N }, (_, n) => {
    const i = n % N
    const j = Math.floor(n / N)
    return {
      i,
      j,
      plan: shiftPlan(
        { x: start + i * (CELL + GAP), y: start + j * (CELL + GAP), w: CELL, d: CELL, r: 0.5 },
        o,
      ),
    }
  }).sort((a, b) => depthOf([a.plan.x, a.plan.y, 0], P) - depthOf([b.plan.x, b.plan.y, 0], P))
  const pads = [
    ...dotGrid(ox - 60, oy - 62, 25, 1, 5, 0, P),
    ...dotGrid(ox - 60, oy + 62, 25, 1, 5, 0, P),
  ]
  const lever = shiftPlan({ x: FRAME - 6, y: -FRAME - 6, w: 4, d: FRAME * 2 + 6, r: 1.6 }, o)
  const ticks = topTicks(ox - 60, ox + 60, 4, 5, oy + 66.5, 0, [1.2, 2.4], P)
  return (
    <g>
      {basePlate(P, board)}
      <Dots points={pads} size={0.6} tone="lo" />
      <Line d={ticks.minor} tone="lo" />
      <Line d={ticks.major} tone="mid" />
      <Solid paths={slabOf(frame.back, 0, 7, P, 3, 0.4)} tone="mid" />
      <Solid paths={slabOf(frame.left, 0, 7, P, 3, 0.4)} tone="mid" />
      <g data-float="">
        <Solid paths={slabOf(substrate, 0, 3, P, 3, 0.4)} tone="mid" />
        <Dots
          points={dotGrid(substrate.x + 3, substrate.y + 3, 2, 2, 66, 3, P)}
          size={0.6}
          tone="mid"
        />
        <Solid paths={slabOf(die, 3, 2.4, P, 3, 0.3)} tone="hi" crease="lo" />
        {cores.map(({ i, j, plan }) => (
          <g key={`${String(i)}-${String(j)}`} data-accent={i === 3 && j === 2 ? "" : undefined}>
            <Solid paths={slabOf(plan, 5.4, 1.1, P, 2, 0.2)} tone="hi" crease="lo" />
          </g>
        ))}
      </g>
      <Solid paths={slabOf(frame.right, 0, 7, P, 3, 0.4)} tone="mid" />
      <Solid
        paths={slabOf(frame.front, 0, 7, P, 3, 0.4)}
        tone="mid"
        inner={sideSeam(frame.front, 2.4, P, 3)}
      />
      <Dots
        points={[
          iso([frame.front.x + 4, frame.front.y + 4.5, 7], P),
          iso([frame.front.x + frame.front.w - 4, frame.front.y + 4.5, 7], P),
          iso([frame.back.x + 4, frame.back.y + 4.5, 7], P),
          iso([frame.back.x + frame.back.w - 4, frame.back.y + 4.5, 7], P),
        ]}
        size={0.55}
        tone="mid"
      />
      <Solid paths={slabOf(lever, 7, 2.2, P, 3, 0.3)} tone="mid" />
      <Solid
        paths={cylinder(ox + FRAME - 4, oy + FRAME + 3, 3.2, 9.2, 3.4, P, 24, 0.4)}
        tone="hi"
        crease="lo"
      />
      <Line d={knurl(ox + FRAME - 4, oy + FRAME + 3, 3.2, 9.2, 12.6, 22, P)} tone="lo" />
    </g>
  )
}

// ---------------------------------------------------------------- energy: a two-stage turbine rotor

export const ENERGY_BOUNDS: Point3[] = [
  [-62, -62, -6],
  [62, 62, -6],
  [62, -62, -6],
  [-62, 62, -6],
  [-55, -55, 66],
  [55, 55, 66],
]

function stage(
  P: Projection,
  [ox, oy]: Origin,
  r: number,
  z: number,
  h: number,
  count: number,
  len: number,
) {
  const centre = depthOf([ox, oy, z], P)
  const blades = Array.from({ length: count }, (_, n) => {
    const a = (n / count) * Math.PI * 2
    const rm = r + len / 2 - 0.5
    const cx = ox + Math.cos(a) * rm
    const cy = oy + Math.sin(a) * rm
    return {
      n,
      depth: depthOf([cx, cy, z], P),
      paths: extrude(bar(cx, cy, a + 0.42, len, 2.6), z + 0.6, h - 1.2, P, { bevel: 0.2 }),
    }
  }).sort((a, b) => a.depth - b.depth)
  const back = blades.filter((b) => b.depth < centre)
  const front = blades.filter((b) => b.depth >= centre)
  return (
    <>
      {back.map((b) => (
        <Solid key={b.n} paths={b.paths} tone="hi" crease="lo" />
      ))}
      <Solid
        paths={cylinder(ox, oy, r, z, h, P, 64, 0.6)}
        tone="mid"
        inner={sideArc(ox, oy, r, z + h / 2, P, 40)}
      />
      <Line d={ring(ox, oy, r - 4, z + h, P, 48)} tone="lo" />
      <Dots
        points={Array.from({ length: 12 }, (_, n) => {
          const a = (n / 12) * Math.PI * 2
          return iso([ox + Math.cos(a) * (r - 8), oy + Math.sin(a) * (r - 8), z + h], P)
        })}
        size={0.55}
        tone="mid"
      />
      {front.map((b) => (
        <Solid key={b.n} paths={b.paths} tone="hi" crease="lo" />
      ))}
    </>
  )
}

export function energy(P: Projection, o: Origin = [0, 0]): ReactNode {
  const [ox, oy] = o
  const plate: Plan = shiftPlan({ x: -60, y: -60, w: 120, d: 120, r: 6 }, o)
  return (
    <g>
      {basePlate(P, plate)}
      <Solid paths={cylinder(ox, oy, 20, 0, 3, P, 48, 0.4)} tone="lo" />
      <Dots
        points={Array.from({ length: 6 }, (_, n) => {
          const a = (n / 6) * Math.PI * 2
          return iso([ox + Math.cos(a) * 16.5, oy + Math.sin(a) * 16.5, 3], P)
        })}
        size={0.55}
        tone="mid"
      />
      <Solid
        paths={cylinder(ox, oy, 11, 3, 18, P, 40, 0.4)}
        tone="mid"
        inner={sideArc(ox, oy, 11, 12, P, 24)}
      />
      <Solid paths={cylinder(ox, oy, 15, 21, 4, P, 44, 0.5)} tone="mid" />
      <g data-float="">
        <Solid paths={cylinder(ox, oy, 5, 25, 34, P, 28)} tone="mid" crease="none" />
        {stage(P, o, 30, 29, 6, 30, 17)}
        {stage(P, o, 22, 42, 5, 24, 13)}
        <Solid paths={cylinder(ox, oy, 8, 52, 3, P, 32, 0.4)} tone="mid" />
        <g data-accent="">
          <Solid paths={cylinder(ox, oy, 5.5, 55, 4, P, 6, 0.3)} tone="hi" crease="lo" />
        </g>
      </g>
    </g>
  )
}

// ---------------------------------------------------------------- quantum: a FeMoco model on a plinth

type Element = "Fe" | "Mo" | "S" | "C"
const SCALE = 11
const deg = (a: number) => (a * Math.PI) / 180
/** Fe7MoS9C: a trigonal prism of six Fe around the carbide, capped by Fe1 and Mo, with three belt and six cap sulfurs. */
const FEMOCO = (() => {
  const atoms: { el: Element; p: Point3 }[] = [{ el: "C", p: [0, 0, 0] }]
  const prismTop: number[] = []
  const prismBottom: number[] = []
  for (const a of [90, 210, 330]) {
    prismTop.push(
      atoms.push({ el: "Fe", p: [1.75 * Math.cos(deg(a)), 1.75 * Math.sin(deg(a)), 1.3] }) - 1,
    )
    prismBottom.push(
      atoms.push({ el: "Fe", p: [1.75 * Math.cos(deg(a)), 1.75 * Math.sin(deg(a)), -1.3] }) - 1,
    )
  }
  const fe1 = atoms.push({ el: "Fe", p: [0, 0, 3.9] }) - 1
  const mo = atoms.push({ el: "Mo", p: [0, 0, -4.1] }) - 1
  const bonds: [number, number][] = []
  for (const i of [...prismTop, ...prismBottom]) bonds.push([0, i])
  for (const [k, a] of [90, 210, 330].entries()) {
    const belt = atoms.push({ el: "S", p: [3.1 * Math.cos(deg(a)), 3.1 * Math.sin(deg(a)), 0] }) - 1
    bonds.push([belt, prismTop[k] ?? 0], [belt, prismBottom[k] ?? 0])
  }
  for (const [k, a] of [30, 150, 270].entries()) {
    const near = [prismTop[k] ?? 0, prismTop[(k + 1) % 3] ?? 0]
    const nearB = [prismBottom[k] ?? 0, prismBottom[(k + 1) % 3] ?? 0]
    const top =
      atoms.push({ el: "S", p: [2.3 * Math.cos(deg(a)), 2.3 * Math.sin(deg(a)), 2.9] }) - 1
    const bottom =
      atoms.push({ el: "S", p: [2.3 * Math.cos(deg(a)), 2.3 * Math.sin(deg(a)), -2.9] }) - 1
    bonds.push(
      [top, fe1],
      [bottom, mo],
      ...near.map((n) => [top, n] as [number, number]),
      ...nearB.map((n) => [bottom, n] as [number, number]),
    )
  }
  return { atoms, bonds }
})()
const RADIUS: Record<Element, number> = { Fe: 0.42, Mo: 0.55, S: 0.36, C: 0.3 }
const MODEL_Z = 66

export const QUANTUM_BOUNDS: Point3[] = [
  [-50, -50, -10],
  [50, 50, -10],
  [50, -50, -10],
  [-50, 50, -10],
  [-40, -40, MODEL_Z + 52],
  [40, 40, MODEL_Z + 52],
]

export function quantum(P: Projection, o: Origin = [0, 0]): ReactNode {
  const [ox, oy] = o
  const plinth: Plan = shiftPlan({ x: -46, y: -46, w: 92, d: 92, r: 5 }, o)
  const label: Plan = shiftPlan({ x: -20, y: 30, w: 40, d: 10, r: 1 }, o)
  const k = cameraOf(P).k
  const world = ({ p }: { p: Point3 }): Point3 => [
    ox + p[0] * SCALE,
    oy + p[1] * SCALE,
    MODEL_Z + p[2] * SCALE,
  ]
  interface Item {
    depth: number
    node: ReactNode
  }
  const items: Item[] = []
  for (const [n, [a, b]] of FEMOCO.bonds.entries()) {
    const pa = world(FEMOCO.atoms[a] ?? { p: [0, 0, 0] })
    const pb = world(FEMOCO.atoms[b] ?? { p: [0, 0, 0] })
    const [x1, y1] = iso(pa, P)
    const [x2, y2] = iso(pb, P)
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`
    items.push({
      depth: (depthOf(pa, P) + depthOf(pb, P)) / 2,
      node: (
        <g key={`b${String(n)}`}>
          <path d={d} className="iso-bond" strokeWidth={(0.22 * SCALE * k).toFixed(2)} />
          <path d={d} className="iso-bond-core" strokeWidth={(0.12 * SCALE * k).toFixed(2)} />
        </g>
      ),
    })
  }
  for (const [n, atom] of FEMOCO.atoms.entries()) {
    const p = world(atom)
    const [x, y] = iso(p, P)
    const r = RADIUS[atom.el] * SCALE * k
    items.push({
      depth: depthOf(p, P) + 0.01,
      node: (
        <g key={`a${String(n)}`} data-accent={atom.el === "C" ? "" : undefined} data-el={atom.el}>
          <circle className="iso-atom-body" cx={x.toFixed(1)} cy={y.toFixed(1)} r={r.toFixed(2)} />
          <circle
            className="iso-atom-shine"
            cx={(x - r * 0.32).toFixed(1)}
            cy={(y - r * 0.34).toFixed(1)}
            r={(r * 0.38).toFixed(2)}
          />
        </g>
      ),
    })
  }
  items.sort((a, b) => a.depth - b.depth)
  const moZ = MODEL_Z - 4.1 * SCALE
  return (
    <g>
      {basePlate(P, plinth, 10)}
      <Solid paths={slabOf(label, 0, 0.8, P, 3)} tone="lo" crease="none" />
      <Line d={planOutline(insetPlan(label, 1.4), 0.8, P)} tone="faint" />
      <Line
        d={[
          lineOnTop([label.x + 4, label.y + 3.6], [label.x + 26, label.y + 3.6], 0.8, P),
          lineOnTop([label.x + 4, label.y + 6.4], [label.x + 18, label.y + 6.4], 0.8, P),
        ].join("")}
        tone="lo"
        free
      />
      <Solid paths={cylinder(ox, oy, 12, 0, 3, P, 40, 0.4)} tone="mid" />
      <Solid
        paths={cylinder(ox, oy, 2.2, 3, moZ - 3 - RADIUS.Mo * SCALE * 0.6, P, 18)}
        tone="mid"
        crease="none"
      />
      <g data-float="">{items.map((item) => item.node)}</g>
    </g>
  )
}

// ---------------------------------------------------------------- cryptography: a prover card folding a proof

export const CRYPTO_BOUNDS: Point3[] = [
  [-84, -56, -6],
  [84, 56, -6],
  [84, -56, -6],
  [-84, 56, -6],
  [40, -20, 46],
  [-76, -46, 26],
]

export function cryptography(P: Projection, o: Origin = [0, 0]): ReactNode {
  const [ox, oy] = o
  const bench: Plan = shiftPlan({ x: -82, y: -54, w: 164, d: 108, r: 6 }, o)
  const pcb: Plan = shiftPlan({ x: -70, y: -40, w: 92, d: 56, r: 2 }, o)
  const shroud: Plan = shiftPlan({ x: -66, y: -37, w: 84, d: 46, r: 6 }, o)
  const bracket: Plan = shiftPlan({ x: -73, y: -44, w: 3, d: 64, r: 0.5 }, o)
  const fans: [number, number][] = [
    [ox - 44, oy - 14],
    [ox - 4, oy - 14],
  ]
  const fanArt = ([fx, fy]: [number, number], i: number) => (
    <g key={i}>
      <Line d={ring(fx, fy, 16.5, 14, P, 48)} tone="lo" />
      <Solid paths={cylinder(fx, fy, 15.5, 12.4, 1.6, P, 48)} tone="lo" crease="none" />
      {Array.from({ length: 9 }, (_, n) => {
        const a = (n / 9) * Math.PI * 2
        return (
          <Solid
            key={n}
            paths={extrude(
              bar(fx + Math.cos(a) * 9.5, fy + Math.sin(a) * 9.5, a + 0.7, 11, 3.4),
              13.4,
              0.6,
              P,
            )}
            tone="mid"
            crease="none"
          />
        )
      })}
      <Solid paths={cylinder(fx, fy, 4.4, 13.4, 1.2, P, 28, 0.3)} tone="hi" crease="lo" />
    </g>
  )
  const fingers = topTicks(pcb.x + 8, pcb.x + 60, 2, 1000, pcb.y + pcb.d - 3.6, 6, [3, 3], P)
  const PLATES = [44, 36, 28, 20, 12]
  const sx = ox + 52
  const sy = oy - 4
  return (
    <g>
      {basePlate(P, bench)}
      <Solid paths={slabOf(bracket, 0, 24, P, 3, 0.3)} tone="mid" />
      {corners(pcb, 5).map(([x, y], i) => (
        <Solid key={i} paths={cylinder(x, y, 2.2, 0, 4, P, 16)} tone="mid" crease="none" />
      ))}
      <Solid paths={slabOf(pcb, 4, 2, P, 3, 0.3)} tone="mid" />
      <Line d={fingers.minor + fingers.major} tone="hi" />
      <Solid paths={slabOf(shroud, 6, 8, P, 6, 0.8)} tone="mid" inner={sideSeam(shroud, 9, P, 6)} />
      {fans.map(fanArt)}
      <Dots
        points={corners(shroud, 3).map(([x, y]) => iso([x, y, 14], P))}
        size={0.55}
        tone="mid"
      />
      <Solid
        paths={slabOf(shiftPlan({ x: 22, y: -18, w: 14, d: 8, r: 0.6 }, o), 0, 1.2, P, 3)}
        tone="lo"
      />
      <g data-float="">
        {[0, 1, 2, 3].map((n) => (
          <Solid
            key={n}
            paths={cylinder(
              sx + (n % 2 === 1 ? 19 : -19),
              sy + (n < 2 ? -19 : 19),
              1.4,
              0,
              6,
              P,
              12,
            )}
            tone="mid"
            crease="none"
          />
        ))}
        {PLATES.map((side, n) => {
          const z = 6 + n * 7
          const plan: Plan = { x: sx - side / 2, y: sy - side / 2, w: side, d: side, r: 1.2 }
          const next = PLATES[n + 1]
          const posts =
            next === undefined
              ? []
              : corners({ x: sx - next / 2, y: sy - next / 2, w: next, d: next, r: 0 }, 2.2)
          return (
            <g key={side} data-accent={n === PLATES.length - 1 ? "" : undefined}>
              <Solid paths={slabOf(plan, z, 2, P, 3, 0.3)} tone="hi" crease="lo" />
              <Line d={planOutline(insetPlan(plan, 2), z + 2, P)} tone="faint" />
              {posts.map(([x, y], i) => (
                <Solid
                  key={i}
                  paths={cylinder(x, y, 0.9, z + 2, 5, P, 10)}
                  tone="mid"
                  crease="none"
                />
              ))}
            </g>
          )
        })}
      </g>
    </g>
  )
}
