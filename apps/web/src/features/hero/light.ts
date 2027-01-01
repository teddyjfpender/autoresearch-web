// Generative "photograph" of light on a wall, rendered as a duotone. After Daylong.
// The scene is described in a virtual 1000 × 697 frame and cropped to whatever box the
// plate actually has, the way a photo would be.

const VW = 1000
const VH = 697

interface Leaves {
  dx: number // offset from patch centre, virtual units
  dy: number
  spread: number
  size: number
  count: number
}

type Point = readonly [number, number]

interface Patch {
  cx: number
  cy: number
  w: number
  h: number
  shear: number // top edge offset relative to the bottom edge
  cols: number
  rows: number
  bar: number // mullion thickness
  blur: number // penumbra, virtual units
  intensity: number
  /** Explicit corners (top-left, top-right, bottom-right, bottom-left) for patches on the floor. */
  quad?: readonly [Point, Point, Point, Point]
  leaves?: Leaves
}

interface Boards {
  vpx: number // vanishing point of the floorboards
  vpy: number
  spacing: number // board width, in units of (x offset / depth)
  k: number // how dark the joints are
}

interface Glow {
  x: number
  y: number
  r: number
  k: number
}

export interface Scene {
  ambient: readonly [number, number] // wall brightness at the left and right edges
  top: number // brightness multiplier at the top edge
  floorY: number
  floorTone: number
  boards?: Boards
  glows: readonly Glow[]
  patches: readonly Patch[]
  bloom: number
  vignette: number
  focusX: number // where to centre a narrow crop, 0..1
  seed: number
}

export interface Palette {
  shadow: string
  mid: string
  high: string
  /** The page colour the image fades into at its edges. */
  ground: string
}

/** 05:30. The window prints itself on the wall as a soft glow lit by the whole sky. */
export const BLUE_HOUR: Scene = {
  ambient: [0.1, 0.3],
  top: 0.8,
  floorY: 640,
  floorTone: 0.62,
  glows: [
    { x: 1060, y: 230, r: 480, k: 0.14 },
    { x: 700, y: 215, r: 260, k: 0.07 },
  ],
  patches: [
    {
      cx: 700,
      cy: 212,
      w: 230,
      h: 280,
      shear: 26,
      cols: 2,
      rows: 3,
      bar: 13,
      blur: 13,
      intensity: 0.42,
      leaves: { dx: -55, dy: 105, spread: 64, size: 28, count: 26 },
    },
  ],
  bloom: 0.35,
  vignette: 0.55,
  focusX: 0.62,
  seed: 11,
}

/** The same window by day: a sunlit patch on a shaded wall, its edges and leaf shadows crisper. */
export const DAYLIGHT: Scene = {
  ambient: [0.46, 0.54],
  top: 1,
  floorY: 640,
  floorTone: 0.9,
  glows: [{ x: 700, y: 215, r: 300, k: 0.06 }],
  patches: [
    {
      cx: 700,
      cy: 212,
      w: 230,
      h: 280,
      shear: 26,
      cols: 2,
      rows: 3,
      bar: 13,
      blur: 7,
      intensity: 0.62,
      leaves: { dx: -55, dy: 105, spread: 64, size: 28, count: 26 },
    },
  ],
  bloom: 0.12,
  vignette: 0.1,
  focusX: 0.62,
  seed: 11,
}

function hexToRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace("#", ""), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const a = hash2(xi, yi, seed)
  const b = hash2(xi + 1, yi, seed)
  const c = hash2(xi, yi + 1, seed)
  const d = hash2(xi + 1, yi + 1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

// Typed-array reads are in bounds by construction throughout this file.
const at = (buf: ArrayLike<number>, i: number): number => buf[i] ?? 0

/** Separable box blur with edge-normalised windows. Three passes approximate a Gaussian. */
function blur(buf: Float32Array, w: number, h: number, radius: number, passes = 3): void {
  const r = Math.max(1, Math.round(radius))
  const tmp = new Float32Array(buf.length)
  const pre = new Float64Array(Math.max(w, h) + 1)
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const row = y * w
      pre[0] = 0
      for (let x = 0; x < w; x++) pre[x + 1] = at(pre, x) + at(buf, row + x)
      for (let x = 0; x < w; x++) {
        const lo = Math.max(0, x - r)
        const hi = Math.min(w - 1, x + r)
        tmp[row + x] = (at(pre, hi + 1) - at(pre, lo)) / (hi - lo + 1)
      }
    }
    for (let x = 0; x < w; x++) {
      pre[0] = 0
      for (let y = 0; y < h; y++) pre[y + 1] = at(pre, y) + at(tmp, y * w + x)
      for (let y = 0; y < h; y++) {
        const lo = Math.max(0, y - r)
        const hi = Math.min(h - 1, y + r)
        buf[y * w + x] = (at(pre, hi + 1) - at(pre, lo)) / (hi - lo + 1)
      }
    }
  }
}

function lut(p: Palette): Float32Array {
  const s = hexToRgb(p.shadow)
  const m = hexToRgb(p.mid)
  const hi = hexToRgb(p.high)
  const out = new Float32Array(256 * 3)
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    const [a, b, k] = t < 0.5 ? [s, m, t / 0.5] : [m, hi, (t - 0.5) / 0.5]
    const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65 // slightly eased, keeps mids open
    for (let c = 0; c < 3; c++) out[i * 3 + c] = at(a, c) + (at(b, c) - at(a, c)) * e
  }
  return out
}

function corner(p: Patch, u: number, v: number): [number, number] {
  if (p.quad) {
    const [tl, tr, br, bl] = p.quad
    const tx = tl[0] + (tr[0] - tl[0]) * u
    const ty = tl[1] + (tr[1] - tl[1]) * u
    const bx = bl[0] + (br[0] - bl[0]) * u
    const by = bl[1] + (br[1] - bl[1]) * u
    return [tx + (bx - tx) * v, ty + (by - ty) * v]
  }
  return [p.cx - p.w / 2 + u * p.w + (0.5 - v) * p.shear, p.cy - p.h / 2 + v * p.h]
}

function pane(
  ctx: CanvasRenderingContext2D,
  p: Patch,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
): void {
  ctx.beginPath()
  const corners: Point[] = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ]
  for (const [index, [u, v]] of corners.entries()) {
    const [x, y] = corner(p, u, v)
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
}

function drawPatch(ctx: CanvasRenderingContext2D, p: Patch, seed: number): void {
  ctx.fillStyle = "#fff"
  let W = p.w
  let H = p.h
  if (p.quad) {
    const [tl, tr, br, bl] = p.quad
    W = (Math.hypot(tr[0] - tl[0], tr[1] - tl[1]) + Math.hypot(br[0] - bl[0], br[1] - bl[1])) / 2
    H = (Math.hypot(bl[0] - tl[0], bl[1] - tl[1]) + Math.hypot(br[0] - tr[0], br[1] - tr[1])) / 2
  }
  const pw = (W - p.bar * (p.cols - 1)) / p.cols
  const ph = (H - p.bar * (p.rows - 1)) / p.rows
  for (let i = 0; i < p.cols; i++) {
    for (let j = 0; j < p.rows; j++) {
      const u0 = (i * (pw + p.bar)) / W
      const v0 = (j * (ph + p.bar)) / H
      pane(ctx, p, u0, v0, u0 + pw / W, v0 + ph / H)
    }
  }
  if (!p.leaves) return
  // A plant on the sill: leaf shadows fanned out from one stem base.
  const L = p.leaves
  const rnd = mulberry32(seed)
  const [qx, qy] = corner(p, 0.5, 0.5)
  const bx = qx + L.dx
  const by = qy + L.dy
  const baseX = bx - L.spread * 0.2
  const baseY = by + L.spread * 1.4
  ctx.fillStyle = "#000"
  ctx.strokeStyle = "#000"
  ctx.lineCap = "round"
  for (let k = 0; k < L.count; k++) {
    const ang = rnd() * Math.PI * 2
    const rad = Math.sqrt(rnd()) * L.spread
    const x = bx + Math.cos(ang) * rad * 1.15
    const y = by + Math.sin(ang) * rad * 0.85
    const sz = L.size * (0.55 + rnd() * 0.75)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(y - baseY, x - baseX) + (rnd() - 0.5) * 0.9)
    ctx.beginPath()
    ctx.ellipse(0, 0, sz, sz * 0.36, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    if (k % 3 === 0) {
      ctx.lineWidth = 1.6 + rnd() * 1.4
      ctx.beginPath()
      ctx.moveTo(baseX, baseY)
      ctx.quadraticCurveTo((baseX + x) / 2 + (rnd() - 0.5) * 30, (baseY + y) / 2, x, y)
      ctx.stroke()
    }
  }
}

/** Wall brightness, 0..1 per pixel, for a `w` × `h` crop of the scene. */
export function renderScene(scene: Scene, w: number, h: number): Float32Array {
  const s = Math.max(w / VW, h / VH)
  const visW = w / s
  const visH = h / s
  const ox = Math.min(Math.max(scene.focusX * VW - visW / 2, 0), VW - visW)
  const oy = Math.min(Math.max(VH / 2 - visH / 2, 0), VH - visH)

  const lum = new Float32Array(w * h)
  const light = new Float32Array(w * h)
  const bloomBuf = new Float32Array(w * h)

  const cvs = document.createElement("canvas")
  cvs.width = w
  cvs.height = h
  const ctx = cvs.getContext("2d", { willReadFrequently: true })
  if (!ctx) return lum
  for (const [index, p] of scene.patches.entries()) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = "#000"
    ctx.fillRect(0, 0, w, h)
    ctx.setTransform(s, 0, 0, s, -ox * s, -oy * s)
    drawPatch(ctx, p, scene.seed + index * 101)
    const { data } = ctx.getImageData(0, 0, w, h)
    const m = new Float32Array(w * h)
    for (let i = 0; i < m.length; i++) m[i] = at(data, i * 4) / 255
    blur(m, w, h, p.blur * s)
    for (let i = 0; i < m.length; i++) light[i] = at(light, i) + at(m, i) * p.intensity
    blur(m, w, h, 38 * s, 2)
    for (let i = 0; i < m.length; i++) bloomBuf[i] = at(bloomBuf, i) + at(m, i) * p.intensity
  }

  const [a0, a1] = scene.ambient
  const { boards } = scene
  const rnd = mulberry32(scene.seed * 7 + 3)

  for (let py = 0; py < h; py++) {
    const vy = oy + py / s
    const ty = Math.max(0, vy / VH)
    const vert = scene.top + (1 - scene.top) * Math.min(1, ty * 1.6)
    const floorK = vy > scene.floorY ? scene.floorTone : 1
    for (let px = 0; px < w; px++) {
      const vx = ox + px / s
      const i = py * w + px
      let a = (a0 + (a1 - a0) * Math.min(1, Math.max(0, vx / VW))) * vert * floorK
      if (boards && vy > scene.floorY) {
        // floorboard joints converge on the vanishing point
        const depth = vy - boards.vpy
        const f = (vx - boards.vpx) / depth / boards.spacing
        const dpx = Math.abs(f - Math.round(f)) * boards.spacing * depth * s
        if (dpx < 1.4) a *= 1 - boards.k * (1 - dpx / 1.4)
        a *= 0.97 + 0.06 * hash2(Math.round(f + 0.5), 7, scene.seed) // board-to-board tone
      }
      for (const g of scene.glows) {
        const dx = vx - g.x
        const gy = vy - g.y
        a += g.k * Math.exp(-(dx * dx + gy * gy) / (g.r * g.r))
      }
      // plaster: two octaves of low-frequency noise
      a +=
        (valueNoise(vx / 90, vy / 90, scene.seed) - 0.5) * 0.045 +
        (valueNoise(vx / 23, vy / 23, scene.seed + 9) - 0.5) * 0.02
      let L = a + at(light, i) * (1.02 - a * 0.55) + at(bloomBuf, i) * scene.bloom
      // vignette within the visible frame
      const nx = px / w - 0.5
      const ny = py / h - 0.5
      L *= 1 - scene.vignette * (nx * nx + ny * ny) * 1.6
      L += (rnd() - 0.5) * 0.03
      lum[i] = Math.min(1, Math.max(0, L))
    }
  }

  // floor edge: soften the wall/floor junction
  const fy = Math.round((scene.floorY - oy) * s)
  if (fy > 1 && fy < h - 1) {
    for (let px = 0; px < w; px++) {
      lum[fy * w + px] = at(lum, fy * w + px) * 0.82
      lum[(fy - 1) * w + px] = at(lum, (fy - 1) * w + px) * 0.92
    }
  }
  return lum
}

/**
 * Map brightness through the three-stop duotone onto the canvas at its own resolution.
 *
 * The tones span only a few 8-bit levels, so plain rounding prints the blur as visible rings.
 * Everything here stays in floating point until the last step, where each output pixel gets
 * half a level of noise before it is rounded: the rings break up into grain too fine to see.
 * The fade into the page is done here for the same reason, instead of with a CSS mask.
 */
export function paint(
  canvas: HTMLCanvasElement,
  lum: Float32Array,
  w: number,
  h: number,
  palette: Palette,
): void {
  const W = canvas.width
  const H = canvas.height
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const img = ctx.createImageData(W, H)
  const table = lut(palette)
  const ground = hexToRgb(palette.ground)
  const out = img.data
  const rnd = mulberry32(97)
  // An ellipse centred on the window, reaching the page colour before the far corner.
  const fx = 0.72
  const fy = 0.38
  const rx = Math.max(fx, 1 - fx) * Math.SQRT2 * 0.7
  const ry = Math.max(fy, 1 - fy) * Math.SQRT2 * 0.7
  for (let py = 0; py < H; py++) {
    const sy = Math.min(h - 1, ((py + 0.5) / H) * h - 0.5)
    const y0 = Math.max(0, Math.floor(sy))
    const y1 = Math.min(h - 1, y0 + 1)
    const ty = Math.max(0, sy - y0)
    const ny = ((py + 0.5) / H - fy) / ry
    for (let px = 0; px < W; px++) {
      const sx = Math.min(w - 1, ((px + 0.5) / W) * w - 0.5)
      const x0 = Math.max(0, Math.floor(sx))
      const x1 = Math.min(w - 1, x0 + 1)
      const tx = Math.max(0, sx - x0)
      const top = at(lum, y0 * w + x0) * (1 - tx) + at(lum, y0 * w + x1) * tx
      const bottom = at(lum, y1 * w + x0) * (1 - tx) + at(lum, y1 * w + x1) * tx
      const L = (top * (1 - ty) + bottom * ty) * 255
      const k0 = Math.min(254, Math.floor(L))
      const kt = L - k0
      const nx = ((px + 0.5) / W - fx) / rx
      const d = Math.min(1, Math.hypot(nx, ny))
      const keep = 1 - d * d * (3 - 2 * d)
      const o = (py * W + px) * 4
      for (let c = 0; c < 3; c++) {
        const tone = at(table, k0 * 3 + c) * (1 - kt) + at(table, k0 * 3 + 3 + c) * kt
        const g = at(ground, c)
        out[o + c] = Math.round(g + (tone - g) * keep + rnd() - 0.5)
      }
      out[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}
