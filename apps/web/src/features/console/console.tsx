"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"

import { CUES, fly, land, pass, placesOnScreen, settle } from "./flight"
import { lineStyle } from "./line"
import { stationOf, trackOf, widthOf, type MapSpec } from "./map-spec"
import { Network } from "./network"

const BACK_BUTTON = ".station:not([inert]) > .station-bar > button"
/**
 * A shared address opens with the console already in place. This runs before the first paint. From
 * the home page the station has been uncovered already, chart and all, so nothing draws itself.
 */
const START_AT_CONSOLE = `document.querySelector('.console').scrollIntoView();
if(/^https?:\\/\\/(?!starknet|gaming)[^/]+\\/$/.test(document.referrer))document.documentElement.dataset.still=''`

/** True where Escape already means something else: a dialog, or a field with text in it. */
const takesEscape = (event: KeyboardEvent) =>
  document.querySelector("dialog[open], [data-dialog]") !== null ||
  event
    .composedPath()
    .some(
      (item) =>
        item instanceof Element &&
        item.matches("dialog, input:not([type=range]), textarea, select, [contenteditable]"),
    )

/**
 * The server could not know the station in an old address or a fragment, and the title it sent is
 * only put in place some time after the page starts. This answers it once.
 */
function keepTitle(title: string) {
  const observer = new MutationObserver(() => {
    if (document.title === title) return
    observer.disconnect()
    document.title = title
  })
  observer.observe(document.head, { childList: true, subtree: true, characterData: true })
  return () => {
    observer.disconnect()
  }
}

export interface StationSlot {
  id: string
  /** The stop the map marks: this one, or where a station that is not on the map was reached from. */
  stop: string
  /** False while the station gives way to the map or to another station. */
  here: boolean
  /** The station has arrived. Anything heavy would hold up the movement, so it waits for this. */
  landed: boolean
  back: () => void
  open: (id: string) => void
}

const Held = ({ station, ...slot }: StationSlot & { station: (slot: StationSlot) => ReactNode }) =>
  station(slot)

/** A map, and whichever station is open in its place. Each station has an address of its own. */
export function MapConsole({
  map,
  initial,
  pathOf,
  nameOf,
  read,
  moved,
  warm,
  station,
  foot,
  tools,
  legend,
  caption,
  mark,
  seen,
  layer,
}: {
  map: MapSpec
  initial: string | null
  /** The address of a station, or of the map itself. */
  pathOf: (id: string | null) => string
  /** Names a station that is open but not on the map. */
  nameOf?: (id: string) => string
  /** The station an address names, or null for the map. */
  read: (location: Location) => string | null
  /** The station named by an address of an older form, which is then replaced by today's. */
  moved?: (location: Location) => string | null
  /** The pointer or the focus has reached a stop, so it may be opened next. */
  warm?: (id: string) => void
  station: (slot: StationSlot) => ReactNode
  /** What follows the console while a station is open. */
  foot?: (id: string) => ReactNode
  /** Stands at the right of the legend. */
  tools?: ReactNode
  /** Stands in place of the map's own list of lines. */
  legend?: ReactNode
  /** The stop the map marks until one is opened, where it is not the map's own start. */
  mark?: string | undefined
  /** Stops that are drawn as opened before. */
  seen?: ReadonlySet<string> | undefined
  /** Stands under the map, in place of the map's own caption. */
  caption?: ReactNode
  /** Something that outlives any one station, laid over them all. */
  layer?: ReactNode
}) {
  const [open, setOpen] = useState(initial)
  /** The station the map marks: one that was touched, or the one that was open. */
  const [latest, setLatest] = useState(initial)
  const last = latest ?? mark ?? map.start
  /**
   * The stations on the page, each lying over the one before it. There is more than one only
   * while the next stop covers the last, and one outlasts `open` while it returns to the map.
   */
  const [held, setHeld] = useState<readonly string[]>(initial === null ? [] : [initial])
  /** Those of them that have arrived. */
  const [landed, setLanded] = useState(held)
  const rootRef = useRef<HTMLDivElement>(null)
  const wasRef = useRef(initial)
  /** Set while the page goes straight to a station, without the flight. */
  const stillRef = useRef(false)
  /** Where the page was scrolled to when a station was opened from the map. */
  const scrolledRef = useRef<number | null>(null)
  const beforeRef = useRef<ReadonlyMap<Element, number>>(new Map())

  function go(id: string | null, still = false) {
    if (id === open || rootRef.current === null) return
    if (open === null) scrolledRef.current = window.scrollY
    beforeRef.current = placesOnScreen(rootRef.current)
    delete document.documentElement.dataset["still"]
    stillRef.current = still
    setOpen(id)
    if (id === null) {
      if (open !== null) setHeld([open])
      return
    }
    if (stationOf(map, id) !== null) setLatest(id)
    if (open === null) {
      setHeld([id])
      setLanded(landed.filter((other) => other === id && held.includes(id)))
    } else if (!held.includes(id)) setHeld([...held, id])
  }
  function visit(id: string | null) {
    window.history.pushState(null, "", pathOf(id))
    go(id)
  }

  const latestRef = useRef({ open, go, visit, read, moved, pathOf, nameOf })
  useLayoutEffect(() => {
    const root = rootRef.current
    const was = wasRef.current
    wasRef.current = open
    if (root === null || was === open) return
    const stop =
      open === null
        ? []
        : [map.manifest.nodes[open]?.[0] ?? latestRef.current.nameOf?.(open) ?? open]
    const title = [...stop, map.title, "autoresearch.fun"].join(" · ")
    document.title = title
    const scroll = () => {
      if (open !== null) root.scrollIntoView({ behavior: "instant" })
      else if (scrolledRef.current !== null)
        window.scrollTo({ top: scrolledRef.current, behavior: "instant" })
    }
    const done = () => {
      const left = open === null ? [] : [open]
      setHeld(left)
      setLanded(left)
    }
    if (stillRef.current) {
      settle(root, scroll, done)
      return keepTitle(title)
    }
    if (open !== null && was !== null) pass(root, beforeRef.current, scroll, done)
    else fly(root, map, open === null ? "map" : "station", beforeRef.current, scroll, done)
    const first = open === null ? ".route a[aria-current]:not(.again)" : BACK_BUTTON
    root.querySelector<HTMLElement>(first)?.focus({ preventScroll: true })
    return
  }, [open, map])
  useEffect(() => land, [])

  useLayoutEffect(() => {
    latestRef.current = { open, go, visit, read, moved, pathOf, nameOf }
  })
  useEffect(() => {
    /** Follows the address. The page's server never sees a fragment, so this also runs at the start. */
    const follow = (event?: Event) => {
      const now = latestRef.current
      const old = now.moved?.(window.location) ?? null
      if (old !== null) window.history.replaceState(null, "", now.pathOf(old))
      now.go(old ?? now.read(window.location), old !== null || event === undefined)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || latestRef.current.open === null || takesEscape(event)) return
      event.preventDefault()
      event.stopPropagation()
      latestRef.current.visit(null)
    }
    // The console places the page itself. A reload still returns to where the reader was.
    const take = () => {
      window.history.scrollRestoration = "manual"
    }
    const release = () => {
      window.history.scrollRestoration = "auto"
    }
    follow()
    take()
    window.addEventListener("popstate", follow)
    window.addEventListener("hashchange", follow)
    window.addEventListener("pageshow", take)
    window.addEventListener("pagehide", release)
    document.addEventListener("keydown", onKey, true)
    return () => {
      release()
      window.removeEventListener("popstate", follow)
      window.removeEventListener("hashchange", follow)
      window.removeEventListener("pageshow", take)
      window.removeEventListener("pagehide", release)
      document.removeEventListener("keydown", onKey, true)
    }
  }, [])

  const top = held.at(-1)
  return (
    <>
      <div
        className="console"
        ref={rootRef}
        data-open={open === null ? undefined : ""}
        data-off={top === undefined || stationOf(map, top) !== null ? undefined : ""}
        style={
          {
            ...CUES,
            "--at": trackOf(map, last)?.color,
            "--ratio": widthOf(map) / map.view.height,
          } as CSSProperties
        }
      >
        <div className="map" inert={open !== null}>
          <div className="legend">
            {legend ??
              map.manifest.tracks.map((line) => (
                <span key={line.name} style={lineStyle(line.color)}>
                  {line.name}
                </span>
              ))}
            {tools === undefined ? null : <div>{tools}</div>}
          </div>
          <Network
            map={map}
            active={last}
            seen={seen}
            hrefOf={pathOf}
            onOpen={visit}
            onMark={setLatest}
            onNear={warm}
          />
          <p>{caption ?? map.caption}</p>
        </div>
        {held.map((id) => (
          <Held
            key={id}
            station={station}
            id={id}
            stop={stationOf(map, id) ?? last}
            here={open === id}
            landed={landed.includes(id)}
            back={() => {
              visit(null)
            }}
            open={visit}
          />
        ))}
        {layer}
      </div>
      {open === null ? null : foot?.(open)}
      {/* A fixed string of our own, with nothing in it from the page or its reader. */}
      {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
      {initial === null ? null : <script dangerouslySetInnerHTML={{ __html: START_AT_CONSOLE }} />}
    </>
  )
}
