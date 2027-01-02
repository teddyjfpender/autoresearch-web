import {
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type Object3D,
} from "three"
import type { Scene } from "./scene"

/** A number that fills every layer of the column. */
const GRAINS = 8448
/** How tall the column is against its radius. */
const ASPECT = 2
const RADIUS = Math.cbrt(GRAINS / (Math.PI * ASPECT))
const WIDTH = 2 * Math.ceil(3 * Math.cbrt(GRAINS))
const MIDDLE = WIDTH / 2 - 0.5
/** One grain in metres, so the pile fits the same floor as the other scenes. */
const SIZE = 0.05
const FRAMES = 200
/** A step of the model is drawn over this many frames, after a moment to see the column stand. */
const PER_STEP = 4
const STANDS = 24

type Heights = Uint32Array<ArrayBuffer>
const fromMiddle = (cell: number) =>
  Math.hypot((cell % WIDTH) - MIDDLE, Math.floor(cell / WIDTH) - MIDDLE)

/** A round column with one grain in each place, counted from the floor up. */
function column(): Heights {
  const heights = new Uint32Array(WIDTH * WIDTH)
  const cells = [...heights.keys()].filter((cell) => fromMiddle(cell) <= RADIUS)
  for (let grain = 0; grain < GRAINS; grain++) {
    const cell = cells[grain % cells.length] ?? 0
    heights[cell] = (heights[cell] ?? 0) + 1
  }
  return heights
}

/** Each pair of neighbours evens out, first along the rows and then across them. */
function slide(heights: Heights) {
  let moved = 0
  for (const stride of [1, WIDTH])
    for (let parity = 0; parity < 2; parity++)
      for (let line = 0; line < WIDTH; line++) {
        let cell = line * (stride === 1 ? WIDTH : 1) + parity * stride
        for (let at = parity; at < WIDTH - 1; at += 2, cell += 2 * stride) {
          const here = heights[cell] ?? 0
          const next = heights[cell + stride] ?? 0
          const by = Math.trunc((here - next) / 2)
          heights[cell] = here - by
          heights[cell + stride] = next + by
          moved += Math.abs(by)
        }
      }
  return moved
}

/** The fall throws each grain outwards, as far as its height and the column's width allow. */
function launch(heights: Heights) {
  const landed = new Uint32Array(heights.length)
  for (const [cell, height] of heights.entries())
    for (let layer = 0; layer < height; layer++) {
      const up = layer + 0.5
      const scale = 1 + Math.min(1.2 * up, Math.sqrt(2.5 * RADIUS * up)) / RADIUS
      const place = (at: number) => Math.floor(WIDTH / 2 + (at - MIDDLE) * scale)
      const to = place(cell % WIDTH) + WIDTH * place(Math.floor(cell / WIDTH))
      landed[to] = (landed[to] ?? 0) + 1
    }
  heights.set(landed)
}

/** Every step until nothing moves. */
function fall(thrown: boolean) {
  const heights = column()
  const steps = [heights.slice()]
  if (thrown) {
    launch(heights)
    steps.push(heights.slice())
  }
  while (slide(heights) > 0) steps.push(heights.slice())
  return steps
}

/** How far the edge has moved, as a share of what Lube and others measured for this shape in 2004. */
function spread(heights: Heights) {
  let edge = 0
  for (const [cell, height] of heights.entries())
    if (height > 0) edge = Math.max(edge, fromMiddle(cell))
  return Math.max(0, Math.round(((edge / RADIUS - 1) / (1.6 * Math.sqrt(ASPECT))) * 100))
}

/** Only grains with an open side can be seen, so only those are drawn. */
function visible(heights: Heights) {
  const out: number[] = []
  for (const [cell, height] of heights.entries()) {
    if (height === 0) continue
    const low = Math.min(
      ...[1, -1, WIDTH, -WIDTH].map((by) => heights[cell + by] ?? 0),
      Math.max(0, height - 1),
    )
    for (let layer = low; layer < height; layer++) out.push(cell, layer)
  }
  return Uint16Array.from(out)
}

export function loadGrains(): Promise<Scene> {
  const versions = [fall(false), fall(true)]
  const seen = versions.map((steps) => steps.map(visible))
  const most = Math.max(...seen.flat().map((list) => list.length / 2))
  const material = new MeshStandardMaterial({ roughness: 0.95 })
  const mesh = new InstancedMesh(new IcosahedronGeometry(SIZE * 0.62, 1), material, most)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  // A little difference in tone, or a pile of one colour reads as a solid.
  const sand = new Color("#d8b27a")
  for (let grain = 0; grain < most; grain++)
    mesh.setColorAt(grain, sand.clone().multiplyScalar(0.78 + ((grain * 7919) % 101) / 240))
  const stepAt = (version: number, frame: number) =>
    Math.min(
      Math.max(0, Math.floor((frame - STANDS) / PER_STEP) + 1),
      (versions[version]?.length ?? 1) - 1,
    )
  const matrix = new Matrix4()
  let drawn = ""
  const object: Object3D = mesh
  return Promise.resolve({
    object,
    frames: FRAMES,
    eye: [3.1, 1.9, 4.1],
    target: [0, 0.35, 0],
    measure: versions.map((steps, version) => {
      const reach = steps.map(spread)
      return Array.from({ length: FRAMES }, (_, frame) => reach[stepAt(version, frame)] ?? 0)
    }),
    show(version, frame) {
      const step = stepAt(version, frame)
      const key = `${String(version)} ${String(step)}`
      if (key === drawn) return
      drawn = key
      const list = seen[version]?.[step] ?? new Uint16Array()
      for (let at = 0; at < list.length; at += 2) {
        const cell = list[at] ?? 0
        matrix.setPosition(
          ((cell % WIDTH) - MIDDLE) * SIZE,
          ((list[at + 1] ?? 0) + 0.5) * SIZE,
          (Math.floor(cell / WIDTH) - MIDDLE) * SIZE,
        )
        mesh.setMatrixAt(at / 2, matrix)
      }
      mesh.count = list.length / 2
      mesh.instanceMatrix.needsUpdate = true
    },
    inspect(on) {
      material.wireframe = on
    },
  })
}
