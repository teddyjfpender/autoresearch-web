import { useEffect, useRef, type KeyboardEvent } from "react"
import { loadOptics, type Optics } from "@/lib/optics"
import { lineStyle } from "./line"
import { isOnPhone, widthOf, type MapSpec, type Place, type Sheet } from "./map-spec"

/** The rails of one drawing, with their trains. The stylesheet shows the one that fits the page. */
function Lines({
  map,
  sheet,
  active,
  className,
}: {
  map: MapSpec
  sheet: Sheet
  active: string
  className?: string
}) {
  const { view } = sheet
  const width = widthOf(sheet)
  const grid = `grid-${className ?? "wide"}`
  return (
    <svg
      className={className}
      viewBox={[0, view.top, width, view.height].join(" ")}
      aria-hidden="true"
    >
      <defs>
        <pattern id={grid} width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="var(--ar-line-strong)" />
        </pattern>
      </defs>
      <rect y={view.top} width={width} height={view.height} fill={`url(#${grid})`} />
      {sheet.rings?.map((r) => (
        <circle
          key={r}
          cx={width / 2}
          cy={view.top + view.height / 2}
          r={r}
          fill="none"
          stroke="var(--ar-line-strong)"
          strokeWidth="1.5"
        />
      ))}
      {sheet.rails.map(({ line, d }) => {
        const track = map.manifest.tracks.find((item) => item.name === line)
        return (
          <g
            key={d}
            className={track?.steps.includes(active) === true ? "" : "rail-muted"}
            stroke={track?.color}
            fill="none"
          >
            <path d={d} strokeWidth="7" />
            <path
              d={d}
              className="pulse"
              stroke="var(--ar-bg-raised)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="10 170"
            />
          </g>
        )
      })}
      <g fill="var(--ar-fg-muted)" fontSize="13" fontFamily="var(--ar-font-mono)">
        {sheet.notes.map(([x, y, text]) => (
          <text key={text} x={x} y={y}>
            {text}
          </text>
        ))}
      </g>
    </svg>
  )
}

/** Where a point of a drawing stands on the page, for the stylesheet. */
const spot = (sheet: Sheet, at: readonly [number, number] | undefined, name = "") => {
  const [x, y] = at ?? [0, 0]
  return {
    [`--${name}x`]: `${String((x / widthOf(sheet)) * 100)}%`,
    [`--${name}y`]: `${String(((y - sheet.view.top) / sheet.view.height) * 100)}%`,
  }
}
/** How far a label is moved from its dot. */
const shift = (sheet: Sheet, place: Place | undefined, name = "") => {
  if (place === undefined) return
  const length = (units: number) => `${String((units / widthOf(sheet)) * 100)}cqw`
  return {
    [`--${name}dx`]: length(place.dx),
    [`--${name}dy`]: length(place.dy),
    ...(place.width === undefined ? {} : { [`--${name}wrap`]: length(place.width) }),
  }
}

/** How near to a stop a finger has to land, in pixels. */
const REACH = 30

/** The stop whose dot or name is nearest to where a finger landed beside them all. */
function nearest(root: HTMLElement, x: number, y: number) {
  let best = REACH
  let found: string | undefined
  for (const link of root.querySelectorAll<HTMLElement>(".route a:not(.again)"))
    for (const part of link.children) {
      const { left, right, top, bottom, width } = part.getBoundingClientRect()
      if (width < 2) continue
      const gap = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom))
      if (gap >= best) continue
      best = gap
      found = link.dataset["stop"]
    }
  return found
}

export function Network({
  map,
  active,
  seen,
  hrefOf,
  onOpen,
  onMark,
  onNear,
}: {
  map: MapSpec
  active: string
  /** Stops that were opened before. */
  seen?: ReadonlySet<string> | undefined
  hrefOf: (id: string) => string
  /** Opens a station in the place of the map. */
  onOpen: (id: string) => void
  /** Marks a station on a drawing that has no room for its name. */
  onMark: (id: string) => void
  /** The pointer or the focus has reached a station, so it may be opened next. */
  onNear?: ((id: string) => void) | undefined
}) {
  const { manifest, positions } = map
  const apiRef = useRef<Optics | null>(null)
  useEffect(() => {
    void loadOptics().then((engine) => {
      apiRef.current = engine
    })
  }, [])
  /** A touch on a drawing without names asks for one first. The next touch opens it. */
  const touch = (id: string) => {
    if (map.phone.hub === true && id !== active && isOnPhone()) onMark(id)
    else onOpen(id)
  }
  function move(event: KeyboardEvent<HTMLAnchorElement>) {
    const axis: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const dir = axis[event.key]
    if (!dir || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return
    const [dx, dy] = dir
    const from = event.currentTarget
    const root = from.closest(".drawing")
    if (!root) return
    event.preventDefault()
    const origin = from.getBoundingClientRect()
    let best = Infinity
    let target: HTMLAnchorElement | null = null
    for (const link of root.querySelectorAll<HTMLAnchorElement>("a")) {
      const rect = link.getBoundingClientRect()
      const x = rect.left + rect.width / 2 - origin.left - origin.width / 2
      const y = rect.top - origin.top
      const forward = dx * x + dy * y
      if (forward < 1) continue
      const side = dy * x - dx * y
      const score = apiRef.current?.distance(forward, side) ?? forward * forward + 3 * side * side
      if (score < best) {
        best = score
        target = link
      }
    }
    if (target) {
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: "nearest" })
    }
  }
  return (
    // Each stop is a link of its own. This only helps a finger that lands beside one.
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-static-element-interactions
    <div
      className="drawing"
      data-hub={map.phone.hub === true ? "" : undefined}
      onClick={({ target, currentTarget, clientX, clientY }) => {
        if (!(target instanceof Element) || target.closest("a") !== null) return
        if (!window.matchMedia("(pointer: coarse)").matches) return
        const id = nearest(currentTarget, clientX, clientY)
        if (id !== undefined) touch(id)
      }}
    >
      <Lines map={map} sheet={map} active={active} />
      <Lines map={map} sheet={map.phone} active={active} className="phone" />
      {manifest.tracks.map(({ name, color, steps }, line) => (
        <div className="route" key={name} style={lineStyle(color)}>
          <strong style={spot(map.phone, map.phone.lines?.[name], "phone-")}>{name}</strong>
          {steps.map((id) => {
            const place = map.places?.[id]
            const onPhone = map.phone.places?.[id]
            // An interchange belongs to two lines, and is drawn once.
            const again = manifest.tracks.slice(0, line).some((track) => track.steps.includes(id))
            return (
              <a
                key={id}
                className={again ? "again" : undefined}
                onKeyDown={move}
                onPointerEnter={() => onNear?.(id)}
                onFocus={() => onNear?.(id)}
                data-stop={id}
                data-seen={seen?.has(id) === true ? "" : undefined}
                href={hrefOf(id)}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return
                  event.preventDefault()
                  // A key or a reader has the name already.
                  if (event.detail === 0) onOpen(id)
                  else touch(id)
                }}
                style={{
                  ...spot(map, positions[id]),
                  ...shift(map, place),
                  ...spot(map.phone, map.phone.positions[id], "phone-"),
                  ...shift(map.phone, onPhone, "phone-"),
                }}
                data-interchange={map.interchanges.includes(id) ? "" : undefined}
                data-label={place === undefined ? map.labels[id] : (place.anchor ?? "middle")}
                data-phone={onPhone === undefined ? undefined : (onPhone.anchor ?? "middle")}
                aria-current={active === id ? "true" : undefined}
              >
                <i />
                <b>{manifest.nodes[id]?.[0]}</b>
              </a>
            )
          })}
        </div>
      ))}
    </div>
  )
}
