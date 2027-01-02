import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from "three"
import { loadKernels, type Kernels } from "./kernels"
import { fetchPack, interleave, toLinear } from "./pack"
import type { Scene } from "./scene"

const STRIDE = 40
const FRAMES = 168
/** Planks, stone and metal: how many of each, and the tint the game gives them. */
const BURST = [
  { count: 24, tint: "#c9925a" },
  { count: 16, tint: "#b9705a" },
  { count: 10, tint: "#9fb2c4" },
]
const PIECES = BURST.reduce((sum, { count }) => sum + count, 0)

/** A small seeded generator, so both versions break the same way. */
function random(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface Piece {
  material: number
  life: number
  tone: number
  position: Vector3
  velocity: Vector3
  turn: Vector3
  spin: Vector3
  scale: Vector3
}

function burst(seed: number): Piece[] {
  const next = random(seed)
  const signed = () => next() * 2 - 1
  return BURST.flatMap(({ count }, material) =>
    Array.from({ length: count }, () => {
      const size = 0.5 + next() * 0.8
      return {
        material,
        // The game clears rubble after about two seconds. Here it stays, so you can see it rest.
        life: 9,
        tone: 0.7 + next() * 0.5,
        position: new Vector3(signed() * 0.9, 1.5 + signed() * 0.9, signed() * 0.9),
        velocity: new Vector3(signed() * 3.1, 1.4 + next() * 3.1, signed() * 3.1),
        turn: new Vector3(signed() * 3, signed() * 3, signed() * 3),
        spin: new Vector3(signed() * 9, signed() * 9, signed() * 9),
        scale: new Vector3(size * (0.7 + next() * 0.7), size, size * (0.6 + next() * 0.9)),
      }
    }),
  )
}

/** Before: a piece bounces as a point 6 cm above the ground, whatever its shape or angle. */
function bounce(pieces: Piece[]) {
  const out = new Float32Array(FRAMES * PIECES * 16)
  const dt = 1 / 60
  const matrix = new Matrix4()
  const rotation = new Quaternion()
  const size = new Vector3()
  for (const [index, piece] of pieces.entries()) {
    const position = piece.position.clone()
    const velocity = piece.velocity.clone()
    const turn = piece.turn.clone()
    const spin = piece.spin.clone()
    let life = piece.life
    for (let frame = 0; frame < FRAMES; frame++) {
      if (frame > 0) {
        life -= dt
        velocity.y -= 17 * dt
        position.addScaledVector(velocity, dt)
        turn.addScaledVector(spin, dt)
        if (position.y < 0.06) {
          position.y = 0.06
          velocity.y = Math.abs(velocity.y) * 0.32
          velocity.x *= 0.55
          velocity.z *= 0.55
          spin.multiplyScalar(0.45)
        }
      }
      rotation.setFromEuler(new Euler(turn.x, turn.y, turn.z))
      size.copy(piece.scale).multiplyScalar(Math.max(0, Math.min(1, life * 3)))
      matrix.compose(position, rotation, size).toArray(out, (frame * PIECES + index) * 16)
    }
  }
  return out
}

/** Now: the game's own kernel, running in this page. */
function shatter(pieces: Piece[], kernels: Kernels) {
  const { at, view } = kernels.room(PIECES * STRIDE)
  const rotation = new Quaternion()
  for (const [index, piece] of pieces.entries()) {
    const record = [piece.life, piece.material, piece.tone, 0]
    rotation.setFromEuler(new Euler(piece.turn.x, piece.turn.y, piece.turn.z))
    record.push(...piece.position.toArray(), ...piece.velocity.toArray(), ...rotation.toArray())
    record.push(...piece.spin.toArray(), ...piece.scale.toArray(), 0, 0, 0, 0)
    new Matrix4().compose(piece.position, rotation, piece.scale).toArray(record, 24)
    view().set(record, index * STRIDE)
  }
  const out = new Float32Array(FRAMES * PIECES * 16)
  for (let frame = 0; frame < FRAMES; frame++) {
    if (frame > 0) kernels.shatter(at, PIECES, 1 / 60)
    const data = view()
    for (let index = 0; index < PIECES; index++) {
      const from = index * STRIDE + 24
      const gone = (data[index * STRIDE] ?? 0) <= 0
      if (!gone) out.set(data.subarray(from, from + 16), (frame * PIECES + index) * 16)
    }
  }
  return out
}

export async function loadRubble(seed: number): Promise<Scene> {
  const [pack, kernels] = await Promise.all([
    fetchPack<{ scale: number }>("/games/debris.bin"),
    loadKernels(),
  ])
  const pieces = burst(seed)
  const versions = [bounce(pieces), shatter(pieces, kernels)]
  const object = new Group()
  const shapes = BURST.map(({ count, tint }, index) => {
    const name = String(index)
    const geometry = new BufferGeometry()
    const points = interleave(pack.i16("position" + name), 3, 1 / pack.head.scale)
    const colors = interleave(pack.u8("color" + name), 4, 1 / 255, toLinear)
    geometry.setAttribute("position", new BufferAttribute(points, 3))
    geometry.setAttribute(
      "color",
      new BufferAttribute(
        colors.map((c, i) => (i % 4 === 3 ? 1 : c)),
        4,
      ),
    )
    geometry.setAttribute(
      "normal",
      new BufferAttribute(interleave(pack.i8("normal" + name), 3, 1 / 127), 3),
    )
    geometry.setIndex(new BufferAttribute(pack.u16("index" + name), 1))
    const mesh = new InstancedMesh(
      geometry,
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      count,
    )
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    const first = pieces.findIndex((piece) => piece.material === index)
    for (let i = 0; i < count; i++)
      mesh.setColorAt(i, new Color(tint).multiplyScalar(pieces[first + i]?.tone ?? 1))
    object.add(mesh)
    return { mesh, points, first, count }
  })

  /** How many pieces reach more than 2 cm into the floor, in each frame. */
  const measure = versions.map((data) =>
    Array.from({ length: FRAMES }, (_, frame) => {
      let sunk = 0
      for (const { points, first, count } of shapes)
        for (let i = first; i < first + count; i++) {
          const at = (frame * PIECES + i) * 16
          const height = (p: number) =>
            (data[at + 1] ?? 0) * (points[p] ?? 0) +
            (data[at + 5] ?? 0) * (points[p + 1] ?? 0) +
            (data[at + 9] ?? 0) * (points[p + 2] ?? 0) +
            (data[at + 13] ?? 0)
          for (let p = 0; p < points.length; p += 3)
            if (height(p) < -0.02) {
              sunk++
              break
            }
        }
      return sunk
    }),
  )
  const matrix = new Matrix4()
  const corner = new Vector3()
  /** Every corner of every piece, at every fourth frame. */
  const outline = Array.from({ length: Math.ceil(FRAMES / 4) }, (_, step, steps = FRAMES / 4) => {
    const frame = Math.round((step / (steps - 1)) * (FRAMES - 1))
    return Float32Array.from(
      versions.flatMap((data) =>
        shapes.flatMap(({ points, first, count }) =>
          Array.from({ length: count }, (_, i) => {
            matrix.fromArray(data, (frame * PIECES + first + i) * 16)
            const out: number[] = []
            for (let p = 0; p < points.length; p += 3)
              out.push(...corner.fromArray(points, p).applyMatrix4(matrix).toArray())
            return out
          }).flat(),
        ),
      ),
    )
  })
  return {
    object,
    frames: FRAMES,
    outline,
    eye: [3.6, 1.7, 4.4],
    target: [0, 0.45, 0],
    measure,
    show(version, frame) {
      const data = versions[version]
      if (data === undefined) return
      const at = Math.min(Math.round(frame), FRAMES - 1) * PIECES
      for (const { mesh, first, count } of shapes) {
        for (let i = 0; i < count; i++) {
          matrix.fromArray(data, (at + first + i) * 16)
          mesh.setMatrixAt(i, matrix)
        }
        mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}
