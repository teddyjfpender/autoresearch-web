/**
 * Axes that respect the data. Every dot chart builds its axes here so that:
 *
 * - the domain is rounded out to whole tick steps, so gridlines frame the data;
 * - ticks land on round values (1, 2, 2.5 or 5 × 10ᵏ, or decades on log scales);
 * - no point sits on the frame: if data comes within a few percent of an edge, the domain grows
 *   by one more step;
 * - labels use exactly as many decimals as the step needs.
 */

export type AxisKind = "lin" | "log"

export interface Axis {
  kind: AxisKind
  /** The rounded domain the axis spans. */
  domain: [number, number]
  /** Labelled tick values, inside the domain. */
  ticks: number[]
  /** Unlabelled minor ticks (log axes only). */
  minor: number[]
  /** Pixel range the domain maps to. */
  range: [number, number]
  /** Data value → pixel. */
  map: (value: number) => number
  /** Pixel → data value. */
  invert: (pixel: number) => number
  /** Tick label, with the step's precision. */
  format: (value: number) => string
}

const STEPS = [1, 2, 2.5, 5, 10] as const

/** Pixels rounded to 0.01: invisible, and identical on the server and in the browser. */
const px = (value: number) => Math.round(value * 100) / 100

/** The round step closest to `raw` from above: 1, 2, 2.5 or 5 × 10ᵏ. */
export function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = STEPS.map((m) => m * magnitude).find((s) => s >= raw * (1 - 1e-9))
  return step ?? 10 * magnitude
}

function decimalsFor(step: number): number {
  for (let d = 0; d <= 8; d += 1) {
    const scaled = step * 10 ** d
    if (Math.abs(scaled - Math.round(scaled)) < 1e-6) return d
  }
  return 8
}

function rounded(value: number, decimals: number): number {
  return Number(value.toFixed(decimals))
}

interface LinearOptions {
  /** Roughly how many labelled ticks to aim for. */
  count?: number
  /** Force the domain to include zero (bars, counts). */
  zero?: boolean
  /** Fixed domain ends, overriding the data on that side. */
  min?: number
  max?: number
  /** Grow by a step when data is closer than this share of the span to an edge. */
  margin?: number
}

/** A linear domain rounded out to whole steps, with round ticks. */
export function niceLinear(
  values: readonly number[],
  options: LinearOptions = {},
): { domain: [number, number]; ticks: number[]; step: number; decimals: number } {
  const finite = values.filter((v) => Number.isFinite(v))
  let lo = options.min ?? Math.min(...finite)
  let hi = options.max ?? Math.max(...finite)
  if (finite.length === 0) {
    lo = options.min ?? 0
    hi = options.max ?? 1
  }
  if (options.zero === true) {
    lo = Math.min(lo, 0)
    hi = Math.max(hi, 0)
  }
  if (hi === lo) {
    const half = lo === 0 ? 1 : Math.abs(lo) * 0.1
    lo -= half
    hi += half
  }
  const count = options.count ?? 5
  const step = niceStep((hi - lo) / count)
  const dataLo = lo
  const dataHi = hi
  let start = options.min ?? Math.floor(dataLo / step + 1e-9) * step
  let end = options.max ?? Math.ceil(dataHi / step - 1e-9) * step
  // Keep points off the frame: add a step where data hugs an edge (never past a fixed end, and
  // never below a zero baseline the caller asked for).
  const margin = (options.margin ?? 0.04) * (end - start)
  if (options.max === undefined && end - dataHi < margin) end += step
  const zeroFloor = options.zero === true && start === 0
  if (options.min === undefined && !zeroFloor && dataLo - start < margin) start -= step
  const decimals = decimalsFor(step)
  const ticks: number[] = []
  const first = Math.ceil(start / step - 1e-9) * step
  for (let v = first; v <= end + step * 1e-9; v += step) ticks.push(rounded(v, decimals))
  return { domain: [rounded(start, decimals), rounded(end, decimals)], ticks, step, decimals }
}

/** A log domain rounded out to whole decades, with decade ticks (and 2, 5 inside short spans). */
export function niceLog(values: readonly number[]): {
  domain: [number, number]
  ticks: number[]
  minor: number[]
} {
  const positive = values.filter((v) => v > 0 && Number.isFinite(v))
  const min = positive.length > 0 ? Math.min(...positive) : 1
  const max = positive.length > 0 ? Math.max(...positive) : 10
  let lo = Math.floor(Math.log10(min) + 1e-9)
  let hi = Math.ceil(Math.log10(max) - 1e-9)
  if (hi === lo) hi += 1
  if (Math.log10(min) - lo < 0.04) lo -= 1
  if (hi - Math.log10(max) < 0.04) hi += 1
  const decades = hi - lo
  const ticks: number[] = []
  const minor: number[] = []
  for (let e = lo; e <= hi; e += 1) {
    ticks.push(10 ** e)
    if (e === hi) break
    for (let m = 2; m <= 9; m += 1) {
      const v = m * 10 ** e
      if (decades <= 2 && (m === 2 || m === 5)) ticks.push(v)
      else minor.push(v)
    }
  }
  return { domain: [10 ** lo, 10 ** hi], ticks, minor }
}

function formatTick(value: number, decimals: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function formatLog(value: number): string {
  const e = Math.log10(value)
  if (Math.abs(e - Math.round(e)) < 1e-9 && Math.abs(e) >= 4) return `10^${String(Math.round(e))}`
  return value >= 1 ? formatTick(value, 0) : String(Number(value.toPrecision(2)))
}

/** Build an axis from data. `range` is in pixels; it may run downwards (y axes). */
export function makeAxis(
  kind: AxisKind,
  values: readonly number[],
  range: [number, number],
  options: LinearOptions & { format?: (value: number) => string } = {},
): Axis {
  if (kind === "log") {
    const { domain, ticks, minor } = niceLog(values)
    const t0 = Math.log10(domain[0])
    const t1 = Math.log10(domain[1])
    const map = (v: number) =>
      px(range[0] + ((Math.log10(v) - t0) / (t1 - t0)) * (range[1] - range[0]))
    const invert = (px: number) =>
      10 ** (t0 + ((px - range[0]) / (range[1] - range[0])) * (t1 - t0))
    return { kind, domain, ticks, minor, range, map, invert, format: options.format ?? formatLog }
  }
  const { domain, ticks, decimals } = niceLinear(values, options)
  const [d0, d1] = domain
  const map = (v: number) => px(range[0] + ((v - d0) / (d1 - d0)) * (range[1] - range[0]))
  const invert = (px: number) => d0 + ((px - range[0]) / (range[1] - range[0])) * (d1 - d0)
  return {
    kind,
    domain,
    ticks,
    minor: [],
    range,
    map,
    invert,
    format: options.format ?? ((v) => formatTick(v, decimals)),
  }
}

/** Nearest point to the pointer within `radius` pixels, for hover. */
export function nearest<T extends { px: number; py: number }>(
  items: readonly T[],
  x: number,
  y: number,
  radius = 28,
): T | null {
  let best: T | null = null
  let dist = radius
  for (const item of items) {
    const d = Math.hypot(item.px - x, item.py - y)
    if (d < dist) {
      dist = d
      best = item
    }
  }
  return best
}

const HOUR = 3_600_000
const TIME_STEPS = [1, 2, 3, 6, 12, 24, 48, 72, 168, 336].map((h) => h * HOUR)

/**
 * A time axis (epoch milliseconds) with ticks on round hours or days, in UTC so the labels don't
 * depend on the reader's clock. The domain is rounded out to whole steps.
 */
export function makeTimeAxis(times: readonly number[], range: [number, number], count = 6): Axis {
  const lo = Math.min(...times)
  const hi = Math.max(...times)
  const span = Math.max(hi - lo, HOUR)
  const step = TIME_STEPS.find((s) => span / s <= count) ?? TIME_STEPS.at(-1) ?? 24 * HOUR
  let start = Math.floor(lo / step) * step
  let end = Math.ceil(hi / step) * step
  if (end - hi < 0.04 * (end - start)) end += step
  if (lo - start < 0.04 * (end - start)) start -= step
  const ticks: number[] = []
  for (let t = start; t <= end; t += step) ticks.push(t)
  const map = (v: number) => px(range[0] + ((v - start) / (end - start)) * (range[1] - range[0]))
  const invert = (px: number) => start + ((px - range[0]) / (range[1] - range[0])) * (end - start)
  const daily = step >= 24 * HOUR
  const format = (v: number) => {
    const d = new Date(v)
    const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
    if (daily) return day
    const time = d.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    })
    return d.getUTCHours() === 0 ? day : time
  }
  return { kind: "lin", domain: [start, end], ticks, minor: [], range, map, invert, format }
}
