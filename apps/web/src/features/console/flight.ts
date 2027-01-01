import type { MapSpec } from "./map-spec"

/* ─────────────────────────────────────────────────────────
 * OPENING A STATION           (ms after the click)
 *
 *    0   the page slides until the console fills the window
 *    0   the chosen dot and name leave for the top left
 *    0   every line runs back along its track: the chosen stop's
 *        own lines into it, the others off their far ends
 *        each stop closes as its line leaves it
 *  170   the two columns close over the empty map from either side
 *  260   the back button, the role and the next stop arrive
 *  280   the chart draws from left to right
 *  600   the name has landed, and the scene is built
 *
 * CLOSING runs the same way back, faster. Every part has one pose on
 * the map and one in the station, so a turn halfway starts from
 * wherever each part has got to.
 *
 * THE NEXT STOP
 *
 *    0   one edge crosses the console from left to right, the way the
 *        line runs: the new station, chart and all, is uncovered over
 *        the old one, which stays where it is until it is covered
 *  480   the old station leaves the page, and the scene is built
 *
 * ARRIVING FROM THE HOME PAGE
 *
 *    0   the same edge uncovers the station's whole page over the home page
 *    0   the dot and name leave the home page for the top left, over that edge
 *  550   the name has landed, and the browser moves to the real page, which
 *        looks the same and does not draw its chart again
 * ───────────────────────────────────────────────────────── */
interface Beat {
  at: number
  for: number
}
const OPEN = {
  page: { at: 0, for: 560 },
  dot: { at: 0, for: 500 }, // a little ahead, so the name settles in behind it
  name: { at: 0, for: 550 },
  rail: { at: 0, for: 380 }, // the longest line takes RAIL_SPREAD longer
  stop: { at: 0, for: 180 }, // after its line has left it
  words: { at: 0, for: 200 },
  main: { at: 170, for: 430 },
  aside: { at: 190, for: 410 },
  bar: { at: 260, for: 320 },
}
const CLOSE: typeof OPEN = {
  page: { at: 0, for: 420 },
  dot: { at: 0, for: 430 }, // and behind it on the way back
  name: { at: 0, for: 390 },
  rail: { at: 60, for: 260 },
  stop: { at: 0, for: 160 }, // once its line has reached it
  words: { at: 200, for: 180 },
  main: { at: 0, for: 260 },
  aside: { at: 0, for: 220 },
  bar: { at: 0, for: 140 },
}
const RAIL_SPREAD = 100
const PASS: Beat = { at: 0, for: 480 }
/** For the stylesheet. The chart draws and the scene is uncovered whenever they are ready. */
export const CUES = {
  "--chart-at": "280ms",
  "--chart-for": "440ms",
  "--model-for": "300ms",
}

const EASE = "cubic-bezier(0.25, 1, 0.5, 1)"
/** Leaves and arrives gently, because its edge crosses the whole console. */
const SWEEP = "cubic-bezier(0.5, 0.1, 0.2, 1)"
/** A little push at the start, because the name is at rest when it is clicked. */
const TRAVEL = "cubic-bezier(0.3, 0.6, 0.1, 1)"
/** When a movement with EASE has covered this share of its way, as a share of its time. */
const timeAt = (way: number) => 1 - (1 - Math.min(1, Math.max(0, way))) ** 0.25

type Pose = Readonly<Record<string, string>>
/** A whole station, uncovered from its left edge and all there. */
const COVERED: Pose = { clipPath: "inset(0% 100% 0% 0%)" }
const WHOLE: Pose = { clipPath: "inset(0% 0% 0% 0%)" }
interface Part {
  el: Element
  map: Pose
  station: Pose
  open: Beat
  close: Beat
  ease?: string
}

/** What is moving now. There is one console on the page. */
const moving = new Map<Element, { animation: Animation; pose: Pose }>()
let turn = 0

function halt() {
  turn += 1
  for (const { animation } of moving.values()) animation.cancel()
  moving.clear()
}

/** Each rail's length, and how far along it each stop lies. It does not change, so it is kept. */
const measured = new WeakMap<MapSpec, { length: number; stops: Map<string, number> }[]>()
function measureTracks(map: MapSpec, paths: readonly SVGPathElement[]) {
  const known = measured.get(map)
  if (known !== undefined) return known
  const tracks = paths.map((path) => {
    const length = path.getTotalLength()
    const stops = new Map<string, number>()
    const near = new Map<string, number>()
    for (let step = 0; step <= 200; step++) {
      const at = path.getPointAtLength((step / 200) * length)
      for (const [id, [x, y]] of Object.entries(map.positions)) {
        const gap = Math.hypot(at.x - x, at.y - y)
        if (gap > 6 || gap >= (near.get(id) ?? Infinity)) continue
        near.set(id, gap)
        stops.set(id, step / 200)
      }
    }
    return { length, stops }
  })
  measured.set(map, tracks)
  return tracks
}

/** Everything that moves between the map and a station, with its two poses. Nothing may be moving while this measures. */
function cast(root: HTMLElement, map: MapSpec): Part[] {
  const parts: Part[] = []
  const all = (query: string) => root.querySelectorAll(query)
  const add = (
    el: Element | null,
    beat: keyof typeof OPEN,
    onMap: Pose,
    station: Pose,
    more: Partial<Part> = {},
  ) => {
    if (el !== null)
      parts.push({ el, map: onMap, station, open: OPEN[beat], close: CLOSE[beat], ...more })
  }

  // The chosen stop is the station's own dot and name, standing where the map has them.
  const chosen = root.querySelector(".route a[aria-current]:not(.again)")
  const id = chosen?.getAttribute("data-stop") ?? ""
  // A station that is not on the map only borrows the dot. Its name opens and closes where it stands.
  const off = root.hasAttribute("data-off")
  for (const [from, to, origin, beat] of [
    ["i", ".station-bar > i", "center", "dot"],
    ["b", ".station-bar h2 b", "left", "name"],
  ] as const) {
    if (off && from === "b") continue
    const a = chosen?.querySelector(from)?.getBoundingClientRect()
    const b = root.querySelector(to)?.getBoundingClientRect()
    if (a === undefined || b === undefined) continue
    const x = origin === "left" ? a.left - b.left : a.left + a.width / 2 - b.left - b.width / 2
    const y = a.top + a.height / 2 - b.top - b.height / 2
    add(
      root.querySelector(to),
      beat,
      {
        transform: `translate(${String(x)}px, ${String(y)}px) scale(${String(a.width / b.width)})`,
      },
      { transform: "translate(0px, 0px) scale(1)" },
      { ease: TRAVEL },
    )
  }

  // The lines, and when each one's end passes each stop.
  const leaves = new Map<string, number>()
  const reaches = new Map<string, number>()
  const drawing = root.querySelector(".drawing svg")
  if (drawing !== null && getComputedStyle(drawing).display !== "none") {
    const paths = [...drawing.querySelectorAll<SVGPathElement>("g > path:not(.pulse)")]
    const tracks = measureTracks(map, paths)
    const longest = Math.max(...tracks.map(({ length }) => length))
    const [cx = 0, cy = 0] = map.positions[id] ?? []
    for (const [index, path] of paths.entries()) {
      const { length, stops } = tracks[index] ?? { length: 0, stops: new Map<string, number>() }
      const gap = (at: number) => {
        const point = path.getPointAtLength(at * length)
        return Math.hypot(point.x - cx, point.y - cy)
      }
      const into = stops.get(id) ?? (gap(0) > gap(1) ? 0 : 1)
      const extra = (length / longest) * RAIL_SPREAD
      const open = { at: OPEN.rail.at, for: OPEN.rail.for + extra }
      const close = { at: CLOSE.rail.at, for: CLOSE.rail.for + extra }
      const dash = (from: number, to: number) => ({
        strokeDasharray: `0px ${String(from * length)}px ${String((to - from) * length)}px ${String(length * 2)}px`,
      })
      add(path, "rail", dash(0, 1), dash(into, into), { open, close })
      for (const [stop, at] of stops) {
        const way = at < into ? at / into : (1 - at) / Math.max(1e-6, 1 - into)
        leaves.set(stop, Math.max(leaves.get(stop) ?? 0, open.at + open.for * timeAt(way)))
        reaches.set(
          stop,
          Math.min(reaches.get(stop) ?? Infinity, close.at + close.for * timeAt(1 - way)),
        )
      }
    }
  }
  for (const stop of all(".route a:not([aria-current])")) {
    const name = stop.getAttribute("data-stop") ?? ""
    // The tail of a line slows down, but a stop should not wait for it.
    const more = {
      open: { at: Math.min(200, leaves.get(name) ?? 0), for: OPEN.stop.for },
      close: { at: Math.min(220, reaches.get(name) ?? 0), for: CLOSE.stop.for },
    }
    add(stop.querySelector("i"), "stop", { transform: "scale(1)" }, { transform: "scale(0)" }, more)
    add(
      stop.querySelector("b"),
      "stop",
      { clipPath: "inset(-20% -10% -40% -10%)" },
      { clipPath: "inset(-20% -10% 120% -10%)" },
      more,
    )
  }

  const shut = { clipPath: "inset(-10% 101% -10% -1%)" }
  const wide = { clipPath: "inset(-10% -1% -10% -1%)" }
  if (off) {
    add(chosen?.querySelector("b") ?? null, "words", wide, shut)
    add(root.querySelector(".station-bar h2 b"), "bar", shut, wide)
  }
  for (const words of all(".legend > *, .route strong, .map > p, .drawing g > text"))
    add(words, "words", wide, shut)
  for (const words of all(".station-bar > p, .station-bar > a")) add(words, "bar", shut, wide)
  add(
    root.querySelector(".station-bar > button"),
    "bar",
    { transform: "scale(0)" },
    { transform: "scale(1)" },
  )
  add(root.querySelector(".station-main"), "main", COVERED, WHOLE)
  add(
    root.querySelector(".station-body > aside"),
    "aside",
    { clipPath: "inset(0% 0% 0% 100%)" },
    WHOLE,
  )
  return parts
}

/** Where everything beside the page's own bar stands on the screen, so that it can slide from there. */
export function placesOnScreen(root: HTMLElement) {
  return new Map(
    [...(root.parentElement?.children ?? [])]
      .filter((el) => getComputedStyle(el).position !== "sticky")
      .map((el) => [el, el.getBoundingClientRect().top]),
  )
}

/** Where a part has got to. */
function poseNow(el: Element, pose: Pose): Keyframe {
  const style = getComputedStyle(el)
  return Object.fromEntries(
    Object.keys(pose).map((key) => [key, style[key as "transform" | "clipPath"]]),
  )
}

function start(el: Element, from: Keyframe, pose: Pose, beat: Beat, easing = EASE) {
  const animation = el.animate([from, pose], {
    delay: beat.at,
    duration: beat.for,
    easing,
    fill: "both",
  })
  moving.get(el)?.animation.cancel()
  moving.set(el, { animation, pose })
}

/** Puts the page where it belongs, and slides everything there from `before`. */
function slide(before: ReadonlyMap<Element, number>, scroll: () => void, beat: Beat) {
  for (const el of before.keys()) {
    moving.get(el)?.animation.cancel()
    moving.delete(el)
  }
  scroll()
  const slides = [...before].map(([el, top]) => ({ el, by: top - el.getBoundingClientRect().top }))
  return () => {
    for (const { el, by } of slides)
      if (el.isConnected && Math.abs(by) > 0.5)
        start(
          el,
          { transform: `translateY(${String(by)}px)` },
          { transform: "translateY(0px)" },
          beat,
          TRAVEL,
        )
  }
}

/** Calls `done` when all that moves has landed, unless it has turned before then. */
function whenLanded(root: HTMLElement, done: () => void) {
  turn += 1
  const mine = turn
  void Promise.allSettled([...moving.values()].map(({ animation }) => animation.finished)).then(
    () => {
      if (mine !== turn) return
      halt()
      delete root.dataset["moving"]
      done()
    },
  )
}

/** Goes straight to the state the page describes, with nothing moving. */
export function settle(root: HTMLElement, scroll: () => void, done: () => void) {
  halt()
  delete root.dataset["moving"]
  scroll()
  done()
}

const isStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * Moves the console to the state the page already describes.
 * `scroll` puts the page where it belongs, and everything then slides there from `before`.
 */
export function fly(
  root: HTMLElement,
  map: MapSpec,
  to: "station" | "map",
  before: ReadonlyMap<Element, number>,
  scroll: () => void,
  done: () => void,
) {
  if (isStill()) {
    settle(root, scroll, done)
    return
  }
  const reached = new Map([...moving].map(([el, { pose }]) => [el, poseNow(el, pose)]))
  halt()
  delete root.dataset["moving"]

  // Measure everything first, then start everything.
  const slideAll = slide(before, scroll, (to === "map" ? CLOSE : OPEN).page)
  const parts = cast(root, map)
  slideAll()
  root.dataset["moving"] = ""
  for (const { el, map: onMap, station, open, close, ease } of parts) {
    const from = reached.get(el)
    const [away, pose, beat] = to === "map" ? [station, onMap, close] : [onMap, station, open]
    // A part caught on its way turns at once.
    start(el, from ?? away, pose, from === undefined ? beat : { at: 0, for: beat.for }, ease)
  }
  whenLanded(root, done)
}

/**
 * Uncovers one station over another. Each lies over the ones before it, so the chosen one and
 * those under it stay whole, and any above it draw back. What is moving already carries on.
 */
export function pass(
  root: HTMLElement,
  before: ReadonlyMap<Element, number>,
  scroll: () => void,
  done: () => void,
) {
  if (isStill()) {
    settle(root, scroll, done)
    return
  }
  slide(before, scroll, OPEN.page)()
  const stations = [...root.querySelectorAll(".station")]
  const chosen = stations.findIndex((el) => !el.hasAttribute("inert"))
  for (const [index, el] of stations.entries()) {
    const pose = index > chosen ? COVERED : WHOLE
    const now = moving.get(el)
    if (now?.pose === pose) continue
    if (now !== undefined) start(el, poseNow(el, pose), pose, PASS, SWEEP)
    else if (index > 0) {
      start(el, COVERED, pose, PASS, SWEEP)
      finishCharts(el)
    }
  }
  whenLanded(root, done)
}

/** The edge has already drawn what it uncovers, so a chart does not draw itself as well. */
function finishCharts(el: Element) {
  for (const drawing of el.getAnimations({ subtree: true }))
    if (drawing instanceof CSSAnimation && drawing.animationName === "draw-line") drawing.finish()
}

/** A copy that looks the same wherever it stands, laid exactly over the original. */
function lift(el: HTMLElement) {
  const copy = document.createElement("span")
  copy.textContent = el.textContent
  const style = getComputedStyle(el)
  for (const key of style) copy.style.setProperty(key, style.getPropertyValue(key))
  const { left, top, width, height } = el.getBoundingClientRect()
  Object.assign(copy.style, {
    position: "fixed",
    inset: `${String(top)}px auto auto ${String(left)}px`,
    width: `${String(width)}px`,
    height: `${String(height)}px`,
    margin: "0",
  })
  return copy
}

/**
 * Uncovers a whole page that holds a station, while the station's dot and name travel to it from
 * `from`. Returns what puts everything back.
 */
export function arrive(
  root: HTMLElement,
  page: HTMLElement,
  from: Element | null,
  done: () => void,
) {
  finishCharts(page)
  const undo: (() => void)[] = []
  const running = [page.animate([COVERED, WHOLE], { duration: PASS.for, easing: SWEEP })]
  for (const [source, target, origin, beat] of [
    ["[data-ride=dot]", ".station-bar > i", "center", OPEN.dot],
    ["[data-ride=name]", ".station-bar h2 b", "left", OPEN.name],
  ] as const) {
    const a = from?.querySelector<HTMLElement>(source)
    const b = page.querySelector<HTMLElement>(target)
    if (a == null || b === null) continue
    const was = a.getBoundingClientRect()
    const is = b.getBoundingClientRect()
    const copy = lift(b)
    copy.style.transformOrigin = origin
    root.append(copy)
    a.style.visibility = b.style.visibility = "hidden"
    const x =
      origin === "left" ? was.left - is.left : was.left + (was.width - is.width) / 2 - is.left
    const y = was.top + was.height / 2 - is.top - is.height / 2
    running.push(
      copy.animate(
        [
          {
            transform: `translate(${String(x)}px, ${String(y)}px) scale(${String(was.width / is.width)})`,
          },
          { transform: "none" },
        ],
        { duration: beat.for, easing: TRAVEL, fill: "backwards" },
      ),
    )
    undo.push(() => {
      copy.remove()
      a.style.visibility = b.style.visibility = ""
    })
  }
  void Promise.all(running.map(({ finished }) => finished)).then(done, () => {
    // It was cancelled, because the home page is back.
  })
  return () => {
    for (const animation of running) animation.cancel()
    for (const put of undo) put()
  }
}

/** Uncovers something that has just changed in its place, the way the next stop is uncovered. */
export function sweep(el: Element) {
  if (!isStill()) el.animate([COVERED, WHOLE], { duration: PASS.for, easing: SWEEP })
}

/** Stops everything where it belongs, for when the console leaves the page. */
export const land = halt
