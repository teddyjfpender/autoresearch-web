/**
 * Turbine geometry, ported from axial-turbine-autoresearch `axial/geometry/sections.py`
 * (`section_points`) and `axial/geometry/cad.py` (`blade`, `_body`), plus a small
 * orthographic projection and painter for the animated rotor view.
 *
 * Frame: the machine axis is +Z (flow direction), the reference blade spans +X, Y is the
 * local tangential direction. Units are millimetres from here on (metres × 1000).
 */
import { DESIGN_DEFAULTS, designRadii, type TurbineDesign, type TurbineRow } from "./design"

const MM = 1000
/** Points per airfoil side (cosine spaced, as the source; CAD uses 33). */
const SAMPLES = 31
/** Span stations added per unit span between declared sections. */
const STATIONS_PER_SPAN = 22
/** Azimuthal facets on the hub lathe. */
const HUB_AZIMUTH = 120

type V3 = readonly [number, number, number]

const n = (a: ArrayLike<number>, i: number) => a[i] ?? 0
const r2 = (v: number) => String(Math.round(v * 100) / 100)

/* ------------------------------------------------------------------ airfoil section */

/** `section_points` from sections.py: finite-TE NACA-4 profile placed at `radius`. */
export function sectionPoints(
  row: TurbineRow,
  sectionIndex: number,
  radiusMm: number,
  samples = SAMPLES,
): V3[] {
  const s = row.sections[sectionIndex]
  if (s === undefined) return []
  const p = 0.4
  const m = s.camber
  const te = row.trailing_edge_fraction ?? DESIGN_DEFAULTS.trailing_edge_fraction
  const pivot = row.pivot_chord_fraction ?? DESIGN_DEFAULTS.pivot_chord_fraction
  const upper: [number, number][] = []
  const lower: [number, number][] = []
  for (let k = 0; k < samples; k++) {
    const x = (1 - Math.cos((Math.PI * k) / (samples - 1))) / 2
    const yc =
      x < p
        ? (m / p ** 2) * (2 * p * x - x * x)
        : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x)
    const dy = x < p ? ((2 * m) / p ** 2) * (p - x) : ((2 * m) / (1 - p) ** 2) * (p - x)
    const theta = Math.atan(dy)
    let yt =
      5 *
      s.thickness *
      (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
    yt += (te / 2) * x ** 4
    upper.push([x - yt * Math.sin(theta), yc + yt * Math.cos(theta)])
    lower.push([x + yt * Math.sin(theta), yc - yt * Math.cos(theta)])
  }
  // foil = upper (LE → TE) then lower (TE → just after LE): one closed loop.
  const foil = [...upper, ...lower.slice(1).reverse()]
  const chord = s.chord_m * MM
  const beta = (s.stagger_deg * Math.PI) / 180
  // Blade handedness follows the declared rotation; stators (0) use +1, signed stagger.
  const hand = row.rotation_sign === 0 ? 1 : row.rotation_sign
  const z0 = row.axial_position_m * MM
  return foil.map(([fx, fy]) => {
    const axial = (fx - pivot) * chord
    const thick = fy * chord
    return [
      radiusMm,
      hand * (-axial * Math.sin(beta) + thick * Math.cos(beta)),
      z0 + axial * Math.cos(beta) + thick * Math.sin(beta),
    ] as const
  })
}

/* ------------------------------------------------------------------ blade lofting */

export interface BladeStations {
  /** Station radii (mm) after hub/tip trimming, root → tip. */
  stations: V3[][]
  /** Points per station loop. */
  loop: number
  rootRadius: number
}

/**
 * The lofted blade, as in `cad.blade`: the root section sits at
 * `min(0.92 hub, 0.95 √(hub² − t²))` (buried in the hub), the tip section at runner/2, sections
 * at `root + span (tip − root)`, and the solid is clipped by the runner cylinder. Between declared
 * sections the loft is approximated with a cubic Hermite through the section points. Points are
 * then clamped to the hub surface (the buried part is never visible) and the tip cylinder.
 */
export function loftBlade(design: TurbineDesign, row: TurbineRow): BladeStations {
  const radii = designRadii(design)
  const hub = radii.hub * MM
  const tip = radii.tip * MM
  const rootWire = sectionPoints(row, 0, 0)
  const tangential = Math.max(...rootWire.map((pt) => Math.abs(pt[1])))
  const root =
    tangential < hub
      ? Math.min(hub * 0.92, 0.95 * Math.sqrt(hub * hub - tangential * tangential))
      : hub * 0.92
  const spans = row.sections.map((s) => s.span)
  const wires = row.sections.map((s, i) => sectionPoints(row, i, root + s.span * (tip - root)))
  const loop = wires[0]?.length ?? 0
  const count = wires.length

  const tangent = (j: number, k: number, axis: number) => {
    const a = Math.max(0, j - 1)
    const b = Math.min(count - 1, j + 1)
    const pa = wires[a]?.[k]
    const pb = wires[b]?.[k]
    return pa === undefined || pb === undefined || b === a
      ? 0
      : (n(pb, axis) - n(pa, axis)) / (n(spans, b) - n(spans, a))
  }

  const stations: V3[][] = []
  for (let j = 0; j < count - 1; j++) {
    const s0 = n(spans, j)
    const s1 = n(spans, j + 1)
    const h = s1 - s0
    const steps = Math.max(1, Math.round(h * STATIONS_PER_SPAN))
    const last = j === count - 2
    for (let q = 0; q <= (last ? steps : steps - 1); q++) {
      const t = q / steps
      const h00 = 2 * t ** 3 - 3 * t ** 2 + 1
      const h10 = t ** 3 - 2 * t ** 2 + t
      const h01 = -2 * t ** 3 + 3 * t ** 2
      const h11 = t ** 3 - t ** 2
      const station: V3[] = []
      for (let k = 0; k < loop; k++) {
        const p0 = wires[j]?.[k] ?? ([0, 0, 0] as const)
        const p1 = wires[j + 1]?.[k] ?? ([0, 0, 0] as const)
        const c = (axis: number) =>
          h00 * n(p0, axis) +
          h10 * h * tangent(j, k, axis) +
          h01 * n(p1, axis) +
          h11 * h * tangent(j + 1, k, axis)
        let x = c(0)
        const y = c(1)
        const z = c(2)
        const rr = Math.hypot(x, y)
        if (rr < hub && Math.abs(y) < hub) x = Math.sqrt(hub * hub - y * y)
        else if (rr > tip && Math.abs(y) < tip) x = Math.sqrt(tip * tip - y * y)
        station.push([x, y, z])
      }
      stations.push(station)
    }
  }
  return { stations, loop, rootRadius: root }
}

/* ------------------------------------------------------------------ camera */

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) > 0 ? Math.hypot(v[0], v[1], v[2]) : 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Upstream three-quarter view: the axis runs ~41° off the line of sight. */
const AZ = (36 * Math.PI) / 180
const EL = (22 * Math.PI) / 180
const VIEW: V3 = norm([Math.sin(AZ) * Math.cos(EL), Math.sin(EL), -Math.cos(AZ) * Math.cos(EL)])
const RIGHT: V3 = norm(cross([0, 1, 0], VIEW))
const UP: V3 = cross(VIEW, RIGHT)
/** Key light from upper left, slightly toward the viewer (camera frame). */
const LIGHT: V3 = norm([
  -0.45 * RIGHT[0] + 0.75 * UP[0] + 0.5 * VIEW[0],
  -0.45 * RIGHT[1] + 0.75 * UP[1] + 0.5 * VIEW[1],
  -0.45 * RIGHT[2] + 0.75 * UP[2] + 0.5 * VIEW[2],
])

const sx = (x: number, y: number, z: number) => x * RIGHT[0] + y * RIGHT[1] + z * RIGHT[2]
const sy = (x: number, y: number, z: number) => -(x * UP[0] + y * UP[1] + z * UP[2])
const depth = (x: number, y: number, z: number) => x * VIEW[0] + y * VIEW[1] + z * VIEW[2]

/** Shade levels between the lit and the dark kit tones (smooth Lambert, quantised). */
export const SHADE_LEVELS = 40

function tone(nx: number, ny: number, nz: number): number {
  const l = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
  const u = (0.95 - l) / 1.75
  return Math.max(0, Math.min(SHADE_LEVELS - 1, Math.round(u * (SHADE_LEVELS - 1))))
}

/* ------------------------------------------------------------------ painter primitives */

/**
 * One painted facet: a screen polygon with a shade tone, plus the edges it owns (outline
 * silhouette, the accent leading edge, hub seams). Facets are small and similar in size, so a
 * per-facet depth sort paints the hub and every blade of every row back to front correctly.
 */
export interface Prim {
  depth: number
  tone: number
  /** Polygon, flat screen xy. */
  poly: number[]
  /** Silhouette segments, flat x1 y1 x2 y2. */
  lines: number[]
  accent: number[]
  seam: number[]
}

const lineD = (ax: number, ay: number, bx: number, by: number) =>
  `M${r2(ax)} ${r2(ay)}L${r2(bx)} ${r2(by)}`

interface RowMesh {
  row: TurbineRow
  loop: number
  stationCount: number
  /** Local points, flat xyz. */
  pts: Float64Array
  /** Local outward face normals per (segment, i), flat xyz; NaN marks a degenerate face. */
  normals: Float64Array
  /** Blade base angle (radians) per blade. */
  angles: number[]
  spin: number
}

function buildRowMesh(design: TurbineDesign, row: TurbineRow): RowMesh {
  const { stations, loop } = loftBlade(design, row)
  const stationCount = stations.length
  const pts = new Float64Array(stationCount * loop * 3)
  for (const [s, st] of stations.entries())
    for (const [i, p] of st.entries()) {
      const o = (s * loop + i) * 3
      pts[o] = p[0]
      pts[o + 1] = p[1]
      pts[o + 2] = p[2]
    }

  const segs = stationCount - 1
  const P = (s: number, i: number): V3 => {
    const o = (s * loop + (i % loop)) * 3
    return [n(pts, o), n(pts, o + 1), n(pts, o + 2)]
  }
  // The loop winding is consistent (upper LE→TE, lower TE→LE), so one sign makes every
  // face normal outward: choose it so the mid-chord upper face points along +thickness.
  const raw = new Float64Array(segs * loop * 3)
  for (let s = 0; s < segs; s++) {
    for (let i = 0; i < loop; i++) {
      const a = P(s, i)
      const b = P(s, i + 1)
      const c = P(s + 1, i + 1)
      const d = P(s + 1, i)
      const nn = cross(
        [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        [d[0] - b[0], d[1] - b[1], d[2] - b[2]],
      )
      const len = Math.hypot(nn[0], nn[1], nn[2])
      const o = (s * loop + i) * 3
      if (len < 1e-6) {
        raw[o] = Number.NaN
        continue
      }
      raw[o] = nn[0] / len
      raw[o + 1] = nn[1] / len
      raw[o + 2] = nn[2] / len
    }
  }
  const midSeg = Math.floor(segs / 2)
  const sec = row.sections[Math.min(row.sections.length - 1, 1)] ?? row.sections[0]
  const beta = ((sec?.stagger_deg ?? 0) * Math.PI) / 180
  const hand = row.rotation_sign === 0 ? 1 : row.rotation_sign
  const upperMid = (midSeg * loop + Math.floor(SAMPLES / 2)) * 3
  const flip =
    n(raw, upperMid + 1) * hand * Math.cos(beta) + n(raw, upperMid + 2) * Math.sin(beta) < 0
      ? -1
      : 1
  const normals = raw.map((v) => v * flip)
  const az = row.azimuth_deg ?? DESIGN_DEFAULTS.azimuth_deg
  const angles = Array.from(
    { length: row.blade_count },
    (_, k) => ((az + (k * 360) / row.blade_count) * Math.PI) / 180,
  )
  return {
    row,
    loop,
    stationCount,
    pts,
    normals,
    angles,
    spin: row.kind === "stator" ? 0 : row.rotation_sign,
  }
}

/** Longest hub facet along the axis, mm (keeps facets comparable to blade facets). */
const HUB_STEP = 3

/**
 * The runner hub around the rows, as a smooth lathe with flat end faces and seams at the
 * hub-segment interfaces. The nose, tail and full centerbody belong to the section view.
 */
function buildHub(design: TurbineDesign, zA: number, zB: number): Prim[] {
  const hub = designRadii(design).hub * MM
  const profile: { z: number; r: number }[] = []
  const RING = 10
  for (let k = 0; k <= RING; k++) profile.push({ z: zA, r: (hub * k) / RING })
  const seamZ = (design.hub_segments ?? []).slice(1).map((seg) => seg.start_m * MM)
  const stops = [zA, ...seamZ.filter((z) => z > zA + 0.5 && z < zB - 0.5), zB]
  const seamAt = new Set<number>()
  for (let j = 0; j < stops.length - 1; j++) {
    const a = n(stops, j)
    const b = n(stops, j + 1)
    const steps = Math.max(1, Math.ceil((b - a) / HUB_STEP))
    for (let q = 1; q <= steps; q++) profile.push({ z: a + ((b - a) * q) / steps, r: hub })
    if (j + 1 < stops.length - 1) seamAt.add(profile.length - 1)
  }
  for (let k = RING - 1; k >= 0; k--) profile.push({ z: zB, r: (hub * k) / RING })
  const normalOf = (k: number, a: number): V3 | null => {
    const p0 = profile[k]
    const p1 = profile[k + 1]
    if (p0 === undefined || p1 === undefined) return null
    const dz = p1.z - p0.z
    const dr = p1.r - p0.r
    const ang = ((a + 0.5) / HUB_AZIMUTH) * Math.PI * 2
    const l = Math.max(1e-9, Math.hypot(dz, dr))
    return [(dz / l) * Math.cos(ang), (dz / l) * Math.sin(ang), -dr / l]
  }

  const pointAt = (k: number, a: number): [number, number, number] => {
    const pr = profile[k] ?? { z: 0, r: 0 }
    const ang = (a / HUB_AZIMUTH) * Math.PI * 2
    const x = pr.r * Math.cos(ang)
    const y = pr.r * Math.sin(ang)
    return [sx(x, y, pr.z), sy(x, y, pr.z), depth(x, y, pr.z)]
  }
  const visible = (k: number, a: number) => {
    const nn = normalOf(k, a)
    return nn !== null && dot(nn, VIEW) > 0
  }
  const prims: Prim[] = []
  for (let k = 0; k < profile.length - 1; k++) {
    for (let a = 0; a < HUB_AZIMUTH; a++) {
      if (!visible(k, a)) continue
      const A = pointAt(k, a)
      const B = pointAt(k, a + 1)
      const C = pointAt(k + 1, a + 1)
      const D = pointAt(k + 1, a)
      const nn = normalOf(k, a) ?? [0, 0, 1]
      const lines: number[] = []
      if (!visible(k, a - 1 < 0 ? HUB_AZIMUTH - 1 : a - 1)) lines.push(A[0], A[1], D[0], D[1])
      if (!visible(k, (a + 1) % HUB_AZIMUTH)) lines.push(B[0], B[1], C[0], C[1])
      prims.push({
        depth: (A[2] + B[2] + C[2] + D[2]) / 4,
        tone: tone(nn[0], nn[1], nn[2]),
        poly: [A[0], A[1], B[0], B[1], C[0], C[1], D[0], D[1]],
        lines,
        accent: [],
        seam: seamAt.has(k + 1) ? [D[0], D[1], C[0], C[1]] : [],
      })
    }
  }
  return prims
}

/* ------------------------------------------------------------------ the rotor scene */

export interface RotorScene {
  viewBox: string
  /** Dash-dot axis, drawn under everything. */
  axis: string
  /** Faint casing bore ring at each rotor row. */
  casing: string
  /** Painter-ordered facets for a rotor angle (radians, positive about +Z). */
  frame: (theta: number) => Prim[]
}

export function buildRotorScene(design: TurbineDesign): RotorScene {
  const radii = designRadii(design)
  const tip = radii.tip * MM
  const meshes = design.rows.map((row) => buildRowMesh(design, row))
  let zMax = -Infinity
  const zs: number[] = []
  for (const m of meshes) {
    let lo = Infinity
    let hi = -Infinity
    for (let o = 2; o < m.pts.length; o += 3) {
      lo = Math.min(lo, n(m.pts, o))
      hi = Math.max(hi, n(m.pts, o))
    }
    zs.push(lo, hi)
    zMax = Math.max(zMax, hi)
  }
  // The runner hub is shown across the rows plus a short collar; a hub segment that runs the
  // whole centerbody (a monolithic runner) would otherwise bury the blades.
  const collar = Math.max(6, radii.hub * MM * 0.35)
  const zLo = Math.min(...zs.filter((_, i) => i % 2 === 0)) - collar
  const zHi = zMax + collar
  const hubPrims = buildHub(design, zLo, zHi)

  // Static bounds: every row's tip circle plus the nose.
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  const grow = (x: number, y: number) => {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  for (const z of zs)
    for (let a = 0; a < 72; a++) {
      const ang = (a / 72) * Math.PI * 2
      const x = tip * Math.cos(ang)
      const y = tip * Math.sin(ang)
      grow(sx(x, y, z), sy(x, y, z))
    }
  for (const p of hubPrims)
    for (let i = 0; i < p.poly.length; i += 2) grow(n(p.poly, i), n(p.poly, i + 1))
  const pad = tip * 0.06
  const viewBox = `${r2(minX - pad)} ${r2(minY - pad)} ${r2(maxX - minX + 2 * pad)} ${r2(maxY - minY + 2 * pad)}`

  const axis = lineD(
    sx(0, 0, zLo - tip * 0.45),
    sy(0, 0, zLo - tip * 0.45),
    sx(0, 0, zHi + tip * 0.45),
    sy(0, 0, zHi + tip * 0.45),
  )
  const casingR = radii.casing * MM
  const casing = meshes
    .filter((m) => m.row.kind === "rotor")
    .map((m) => {
      const z = m.row.axial_position_m * MM
      let d = ""
      for (let a = 0; a <= 72; a++) {
        const ang = (a / 72) * Math.PI * 2
        const x = casingR * Math.cos(ang)
        const y = casingR * Math.sin(ang)
        d += `${a === 0 ? "M" : "L"}${r2(sx(x, y, z))} ${r2(sy(x, y, z))}`
      }
      return d
    })
    .join("")

  const maxPts = Math.max(0, ...meshes.map((m) => m.pts.length / 3))
  const maxFaces = Math.max(0, ...meshes.map((m) => (m.stationCount - 1) * m.loop))
  const PX = new Float64Array(maxPts)
  const PY = new Float64Array(maxPts)
  const PD = new Float64Array(maxPts)
  const VIS = new Uint8Array(maxFaces)
  const T = new Uint8Array(maxFaces)

  const frame = (theta: number): Prim[] => {
    const prims: Prim[] = hubPrims.slice()
    for (const m of meshes) {
      const { loop, pts, normals, stationCount } = m
      const segs = stationCount - 1
      const count = pts.length / 3
      for (const base of m.angles) {
        const ang = base + theta * m.spin
        const c = Math.cos(ang)
        const s = Math.sin(ang)
        for (let p = 0; p < count; p++) {
          const x = n(pts, p * 3)
          const y = n(pts, p * 3 + 1)
          const z = n(pts, p * 3 + 2)
          const X = x * c - y * s
          const Y = x * s + y * c
          PX[p] = sx(X, Y, z)
          PY[p] = sy(X, Y, z)
          PD[p] = depth(X, Y, z)
        }
        for (let f = 0; f < segs * loop; f++) {
          const nx = n(normals, f * 3)
          if (Number.isNaN(nx)) {
            VIS[f] = 0
            continue
          }
          const ny = n(normals, f * 3 + 1)
          const nz = n(normals, f * 3 + 2)
          const NX = nx * c - ny * s
          const NY = nx * s + ny * c
          VIS[f] = NX * VIEW[0] + NY * VIEW[1] + nz * VIEW[2] > 0 ? 1 : 0
          T[f] = tone(NX, NY, nz)
        }
        const capVisible = c * VIEW[0] + s * VIEW[1] > 0
        const wrap = (i: number) => ((i % loop) + loop) % loop
        const vis = (seg: number, i: number) =>
          seg >= 0 && seg < segs && n(VIS, seg * loop + wrap(i)) === 1
        const pid = (st: number, i: number) => st * loop + wrap(i)
        const X = (q: number) => n(PX, q)
        const Yp = (q: number) => n(PY, q)

        for (let seg = 0; seg < segs; seg++) {
          for (let i = 0; i < loop; i++) {
            if (!vis(seg, i)) continue
            const a = pid(seg, i)
            const b = pid(seg, i + 1)
            const cc = pid(seg + 1, i + 1)
            const d = pid(seg + 1, i)
            const lines: number[] = []
            if (!vis(seg, i - 1)) lines.push(X(a), Yp(a), X(d), Yp(d))
            if (!vis(seg, i + 1)) lines.push(X(b), Yp(b), X(cc), Yp(cc))
            if (seg > 0 ? !vis(seg - 1, i) : true) lines.push(X(a), Yp(a), X(b), Yp(b))
            if (seg < segs - 1 ? !vis(seg + 1, i) : !capVisible)
              lines.push(X(d), Yp(d), X(cc), Yp(cc))
            prims.push({
              depth: (n(PD, a) + n(PD, b) + n(PD, cc) + n(PD, d)) / 4,
              tone: n(T, seg * loop + i),
              poly: [X(a), Yp(a), X(b), Yp(b), X(cc), Yp(cc), X(d), Yp(d)],
              lines,
              // Leading edge (loop point 0) is the accent.
              accent:
                i === 0
                  ? [X(a), Yp(a), X(d), Yp(d)]
                  : i === loop - 1
                    ? [X(b), Yp(b), X(cc), Yp(cc)]
                    : [],
              seam: [],
            })
          }
        }
        if (capVisible) {
          const top = stationCount - 1
          const poly: number[] = []
          const lines: number[] = []
          let dsum = 0
          for (let i = 0; i < loop; i++) {
            const q = pid(top, i)
            const q1 = pid(top, i + 1)
            poly.push(X(q), Yp(q))
            lines.push(X(q), Yp(q), X(q1), Yp(q1))
            dsum += n(PD, q)
          }
          prims.push({
            depth: dsum / loop,
            tone: tone(c, s, 0),
            poly,
            lines,
            accent: [],
            seam: [],
          })
        }
      }
    }
    prims.sort((p, q) => p.depth - q.depth)
    return prims
  }

  return { viewBox, axis, casing, frame }
}

/** One SVG path per painter run of equal tone (server / static rendering of a frame). */
export function framePaths(prims: Prim[]) {
  interface Run {
    tone: number
    fill: string
    lines: string
    accent: string
    seam: string
  }
  const runs: Run[] = []
  let cur: Run | undefined
  for (const p of prims) {
    if (cur?.tone !== p.tone) {
      cur = { tone: p.tone, fill: "", lines: "", accent: "", seam: "" }
      runs.push(cur)
    }
    let d = ""
    for (let i = 0; i < p.poly.length; i += 2)
      d += `${i === 0 ? "M" : "L"}${r2(n(p.poly, i))} ${r2(n(p.poly, i + 1))}`
    cur.fill += `${d}Z`
    for (let i = 0; i < p.lines.length; i += 4)
      cur.lines += lineD(n(p.lines, i), n(p.lines, i + 1), n(p.lines, i + 2), n(p.lines, i + 3))
    for (let i = 0; i < p.accent.length; i += 4)
      cur.accent += lineD(
        n(p.accent, i),
        n(p.accent, i + 1),
        n(p.accent, i + 2),
        n(p.accent, i + 3),
      )
    for (let i = 0; i < p.seam.length; i += 4)
      cur.seam += lineD(n(p.seam, i), n(p.seam, i + 1), n(p.seam, i + 2), n(p.seam, i + 3))
  }
  return runs
}

/* ------------------------------------------------------------------ meridional section */

export interface SectionShape {
  d: string
  kind: "wall" | "body" | "rotating" | "rotor" | "stator"
}
export interface SectionLabel {
  x: number
  y: number
  text: string
  anchor: "start" | "middle" | "end"
  rotate?: number
  minor?: boolean
}
export interface SectionScene {
  viewBox: string
  shapes: SectionShape[]
  /** Leading edges of every blade row (the accent detail). */
  leading: string
  /** Hub segment interfaces (sealed contacts). */
  seams: string
  axis: string
  dims: string
  labels: SectionLabel[]
  font: number
}

const fmt = (mm: number) => String(Math.round(mm))

/** A side cut (z right, r up) of the full machine at true scale, as built in cad._body. */
export function buildSectionScene(design: TurbineDesign): SectionScene {
  const radii = designRadii(design)
  const pipe = radii.pipe * MM
  const casing = radii.casing * MM
  const hub = radii.hub * MM
  const tip = radii.tip * MM
  const t = (design.casing_thickness_m ?? DESIGN_DEFAULTS.casing_thickness_m) * MM
  const z1 = design.inlet_length_m * MM
  const z2 = z1 + design.duct_length_m * MM
  const z3 = z2 + design.diffuser_length_m * MM
  const nose = design.nose_length_m * MM
  const tail = design.tail_length_m * MM
  const ellipsoidal =
    (design.centerbody_profile ?? DESIGN_DEFAULTS.centerbody_profile) === "ellipsoidal"
  const Y = (r: number) => -r
  const shapes: SectionShape[] = []

  // Casing walls, upper and lower: inner bore (pipe → casing → pipe) offset by thickness.
  for (const side of [1, -1]) {
    const inner: [number, number][] = [
      [0, pipe],
      [z1, casing],
      [z2, casing],
      [z3, pipe],
    ]
    const outer = inner.map(([z, r]) => [z, r + t] as [number, number]).reverse()
    const d =
      [...inner, ...outer]
        .map(([z, r], i) => `${i === 0 ? "M" : "L"}${r2(z)} ${r2(Y(side * r))}`)
        .join("") + "Z"
    shapes.push({ d, kind: "wall" })
  }

  // Centerbody profile (upper half), mirrored.
  const prof: [number, number][] = []
  const K = 16
  for (let k = 0; k <= K; k++) {
    const a = (k / K) * (Math.PI / 2)
    prof.push(
      ellipsoidal
        ? [z1 - nose * Math.cos(a), hub * Math.sin(a)]
        : [z1 - nose * (1 - k / K), (hub * k) / K],
    )
  }
  for (let k = 0; k <= K; k++) {
    const a = (k / K) * (Math.PI / 2)
    prof.push(
      ellipsoidal
        ? [z2 + tail * Math.sin(a), hub * Math.cos(a)]
        : [z2 + (tail * k) / K, hub * (1 - k / K)],
    )
  }
  const body =
    [...prof, ...prof.map(([z, r]) => [z, -r] as [number, number]).reverse()]
      .map(([z, r], i) => `${i === 0 ? "M" : "L"}${r2(z)} ${r2(Y(r))}`)
      .join("") + "Z"
  shapes.push({ d: body, kind: "body" })

  // Rotating hub segments (owned by a rotor) are tinted; seams drawn as lines.
  const rOf = (z: number) => {
    if (z <= z1) {
      const u = Math.min(1, Math.max(0, (z - (z1 - nose)) / nose))
      return ellipsoidal ? hub * Math.sqrt(Math.max(0, 1 - (1 - u) ** 2)) : hub * u
    }
    if (z >= z2) {
      const u = Math.min(1, Math.max(0, (z - z2) / tail))
      return ellipsoidal ? hub * Math.sqrt(Math.max(0, 1 - u * u)) : hub * (1 - u)
    }
    return hub
  }
  let seams = ""
  for (const seg of design.hub_segments ?? []) {
    const a = seg.start_m * MM
    const b = seg.end_m * MM
    if (seg.owner_row != null && seg.owner_row !== "") {
      const pts: [number, number][] = []
      for (let k = 0; k <= 12; k++) {
        const z = a + ((b - a) * k) / 12
        pts.push([z, rOf(z)])
      }
      const d =
        [...pts, ...pts.map(([z, r]) => [z, -r] as [number, number]).reverse()]
          .map(([z, r], i) => `${i === 0 ? "M" : "L"}${r2(z)} ${r2(Y(r))}`)
          .join("") + "Z"
      shapes.push({ d, kind: "rotating" })
    }
  }
  const segs = design.hub_segments ?? []
  for (const seg of segs.slice(1)) {
    const z = seg.start_m * MM
    const r = rOf(z)
    seams += lineD(z, Y(r), z, Y(-r))
  }

  // Blade rows: meridional projection (axial extent of every lofted station vs radius).
  let leading = ""
  const labels: SectionLabel[] = []
  const font = Math.max(7, z3 / 62)
  let lastLabelX = -Infinity
  let lift = 0
  for (const row of design.rows) {
    const { stations } = loftBlade(design, row)
    const lead: [number, number][] = []
    const trail: [number, number][] = []
    for (const st of stations) {
      let lo = Infinity
      let hi = -Infinity
      let rr = 0
      for (const p of st) {
        lo = Math.min(lo, p[2])
        hi = Math.max(hi, p[2])
        rr = Math.max(rr, Math.hypot(p[0], p[1]))
      }
      const rad = Math.min(tip, Math.max(hub, rr))
      lead.push([lo, rad])
      trail.push([hi, rad])
    }
    if (lead[0]) lead[0][1] = hub
    if (trail[0]) trail[0][1] = hub
    for (const side of [1, -1]) {
      const poly = [...lead, ...trail.reverse()]
      trail.reverse()
      const d =
        poly.map(([z, r], i) => `${i === 0 ? "M" : "L"}${r2(z)} ${r2(Y(side * r))}`).join("") + "Z"
      shapes.push({ d, kind: row.kind === "stator" ? "stator" : "rotor" })
      leading += lead
        .map(([z, r], i) => `${i === 0 ? "M" : "L"}${r2(z)} ${r2(Y(side * r))}`)
        .join("")
    }
    const zc = row.axial_position_m * MM
    const sign = row.kind === "stator" ? " ·" : row.rotation_sign > 0 ? " ↻" : " ↺"
    const text = `${row.name} ×${String(row.blade_count)}${sign}`
    // Stagger labels of rows that sit closer than a label width.
    lift = zc - lastLabelX < text.length * font * 0.62 ? (lift === 0 ? 1 : 0) : 0
    lastLabelX = zc
    labels.push({
      x: zc,
      y: Y(casing + t) - font * (0.9 + lift * 1.15),
      text,
      anchor: "middle",
    })
  }

  // Dimensions.
  const tick = font * 0.45
  let dims = ""
  const vDim = (z: number, r: number) => {
    dims += lineD(z, Y(r), z, Y(-r))
    dims += lineD(z - tick, Y(r), z + tick, Y(r)) + lineD(z - tick, Y(-r), z + tick, Y(-r))
  }
  // Ø pipe at the inlet flange.
  const zP = -font * 1.2
  vDim(zP, pipe)
  dims += lineD(zP - tick, Y(pipe), 0, Y(pipe)) + lineD(zP - tick, Y(-pipe), 0, Y(-pipe))
  labels.push({
    x: zP - font * 0.5,
    y: 0,
    text: `Ø${fmt(pipe * 2)}`,
    anchor: "middle",
    rotate: -90,
  })
  // Ø runner (blade tips) just downstream of the last row, inside the duct.
  const lastRow = design.rows.at(-1)
  const zR = Math.min(
    z2 - font * 0.6,
    (lastRow?.axial_position_m ?? 0) * MM +
      Math.max(...design.rows.flatMap((r) => r.sections.map((s) => s.chord_m * MM))) * 0.5 +
      font * 1.4,
  )
  vDim(zR, tip)
  labels.push({
    x: zR + font * 0.55,
    y: Y(hub + (tip - hub) * 0.5),
    text: `Ø${fmt(tip * 2)}`,
    anchor: "middle",
    rotate: -90,
  })
  // Hub ratio with a leader from the nose shoulder.
  labels.push({
    x: z1 - nose * 0.2,
    y: Y(-hub) + font * 1.6,
    text: `hub ${design.hub_ratio.toFixed(2)}`,
    anchor: "middle",
  })
  // Axial chain below: inlet | duct | diffuser.
  const yb = Y(-(pipe + t)) + font * 1.1
  dims += lineD(0, yb, z3, yb)
  for (const z of [0, z1, z2, z3]) dims += lineD(z, yb - tick, z, yb + tick)
  const chain: [number, number, string][] = [
    [0, z1, "inlet"],
    [z1, z2, "duct"],
    [z2, z3, "diffuser"],
  ]
  for (const [a, b, name] of chain)
    labels.push({
      x: (a + b) / 2,
      y: yb + font * 1.15,
      text: `${name} ${fmt(b - a)}`,
      anchor: "middle",
      minor: name === "inlet" && b - a < font * 9,
    })
  // Overall length.
  labels.push({
    x: z3,
    y: Y(pipe + t) - font * 0.9,
    text: `L ${fmt(z3)} mm`,
    anchor: "end",
    minor: true,
  })

  const axis = lineD(-font * 0.4, 0, z3 + font * 0.4, 0)
  const minX = zP - font * 1.6
  const maxX = z3 + font * 0.8
  const minY = Y(pipe + t) - font * 3.3
  const maxY = yb + font * 1.7
  return {
    seams,
    viewBox: `${r2(minX)} ${r2(minY)} ${r2(maxX - minX)} ${r2(maxY - minY)}`,
    shapes,
    leading,
    axis,
    dims,
    labels,
    font,
  }
}
