import { Vector3 } from "three"

/**
 * The points on a subject's edge, at even steps through its replay. Each step holds every version,
 * so a comparison and each single version share one view. Points are relative to its travel.
 */
export type Outline = readonly Float32Array[]

/** The share of the pane left empty on each side of the subject. */
const MARGIN = 0.06
/** Panning is worth it only when it lets the camera come this much closer. */
const WORTH_PANNING = 1.15

/** Directions spread evenly over a sphere. */
const DIRECTIONS = Array.from({ length: 96 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 96) * 2
  const turn = i * Math.PI * (3 - Math.sqrt(5))
  const r = Math.sqrt(1 - y * y)
  return [Math.cos(turn) * r, y, Math.sin(turn) * r] as const
})

/** The few points that stick out furthest, which are enough to frame all of them. */
export function outermost(points: ArrayLike<number>, among: readonly number[]) {
  const kept = new Set<number>()
  for (const [x, y, z] of DIRECTIONS) {
    let best = -Infinity
    let at = -1
    for (const i of among) {
      const out =
        (points[i * 3] ?? 0) * x + (points[i * 3 + 1] ?? 0) * y + (points[i * 3 + 2] ?? 0) * z
      if (out > best) {
        best = out
        at = i
      }
    }
    if (at >= 0) kept.add(at)
  }
  return [...kept]
}

/**
 * The calmest path that stays between a low and a high limit at every step: a string pulled tight,
 * with its corners rounded off.
 */
function calmest(limits: readonly (readonly [low: number, high: number])[]) {
  let path = limits.map(([low, high]) => (low + high) / 2)
  for (let pass = 0; pass < 1500; pass++) {
    const held = pass < 1490
    path = path.map((value, at) => {
      const eased = ((path[at - 1] ?? value) + value + (path[at + 1] ?? value)) / 3
      const [low, high] = limits[at] ?? [eased, eased]
      return held ? Math.min(high, Math.max(low, eased)) : eased
    })
  }
  return path
}

/**
 * The closest camera that keeps the whole outline inside the pane, looking from one direction.
 *
 * For a camera at height `c` and depth `e`, a point at height `b` and depth `d` is below the top
 * edge when `b - k * d <= c - k * e`. So one number for each edge of the pane sums up a whole
 * outline, and the camera follows from those without any search.
 */
export function frameOutline(
  outline: Outline,
  away: Vector3,
  aspect: number,
  /** Half the height of view, as a tangent. */
  tangent: number,
) {
  const ahead = away.clone().normalize().negate()
  const right = ahead
    .clone()
    .cross(new Vector3(0, 1, 0))
    .normalize()
  const up = right.clone().cross(ahead)
  const tall = tangent * (1 - 2 * MARGIN)
  const wide = tall * aspect

  let near = Infinity
  let far = -Infinity
  const edges = outline.map((points) => {
    const edge = { right: -Infinity, left: Infinity, top: -Infinity, bottom: Infinity }
    for (let i = 0; i < points.length; i += 3) {
      const [x = 0, y = 0, z = 0] = [points[i], points[i + 1], points[i + 2]]
      const a = x * right.x + y * right.y + z * right.z
      const b = x * up.x + y * up.y + z * up.z
      const d = x * ahead.x + y * ahead.y + z * ahead.z
      edge.right = Math.max(edge.right, a - wide * d)
      edge.left = Math.min(edge.left, a + wide * d)
      edge.top = Math.max(edge.top, b - tall * d)
      edge.bottom = Math.min(edge.bottom, b + tall * d)
      near = Math.min(near, d)
      far = Math.max(far, d)
    }
    return edge
  })

  const rightmost = Math.max(...edges.map((edge) => edge.right))
  const leftmost = Math.min(...edges.map((edge) => edge.left))
  const across = (rightmost + leftmost) / 2
  /** How deep the camera may stand for a height at each step, so that no edge is crossed. */
  const depth = (heights: readonly number[]) =>
    Math.min(
      (leftmost - rightmost) / 2 / wide,
      ...edges.map((edge, at) => {
        const height = heights[at] ?? 0
        return Math.min(height - edge.top, edge.bottom - height) / tall
      }),
    )
  const middle = (near + far) / 2
  const top = Math.max(...edges.map((edge) => edge.top))
  const bottom = Math.min(...edges.map((edge) => edge.bottom))
  const still = edges.map(() => (top + bottom) / 2)
  const centred = edges.map((edge) => (edge.top + edge.bottom) / 2)
  const closest = middle - depth(centred)
  let heights = still
  if (middle - depth(still) > closest * WORTH_PANNING) {
    // A little further back than the closest view, so the camera has room to move smoothly.
    const eye = middle - closest * 1.05
    heights = calmest(
      edges.map((edge) => [edge.top + tall * eye, edge.bottom - tall * eye] as const),
    )
  }
  const distance = middle - depth(heights)
  const base = heights[0] ?? 0
  return {
    distance,
    target: new Vector3()
      .addScaledVector(right, across)
      .addScaledVector(up, base)
      .addScaledVector(ahead, middle),
    up,
    /** How far the camera has moved up by a point in the replay, from 0 to 1. */
    rise(progress: number) {
      const at = Math.min(Math.max(progress, 0), 1) * (heights.length - 1)
      const from = heights[Math.floor(at)] ?? base
      const to = heights[Math.ceil(at)] ?? from
      return from + (to - from) * (at % 1) - base
    },
  }
}
export type Framing = ReturnType<typeof frameOutline>
