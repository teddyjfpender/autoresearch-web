"use client"
/* eslint-disable @eslint-react/no-array-index-key -- fixed, never-reordered part lists */

/**
 * The walk-step line, live. One loop drives a clock through `poseAt` and writes transforms,
 * paths and the readout through refs; React only re-renders when the station changes.
 * Loop, in-view and stillness hooks follow the Anatomy skill kit (kit/react/live.tsx, MIT
 * License, Copyright (c) 2026 Ryan).
 */
import { cn } from "@autoresearch/ui/lib/cn"
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from "react"

import { Dots, Line, Solid, SolidSlot, paintSolid } from "./draw"
import {
  BASE_ART,
  CONTROL_ART,
  GATES,
  HEIGHT,
  HIST_ART,
  LABELS,
  PUCKS,
  WIDTH,
  WIRES,
  at,
  barLabelAt,
  barOf,
  barTopAt,
  glyphAt,
} from "./geometry"
import {
  AMPLITUDES,
  GATE_X,
  LOOP,
  SLICE,
  STATIONS,
  arriveAt,
  poseAt,
  readoutOf,
  workSpan,
  type Pose,
} from "./model"

const GLYPHS = Array.from({ length: SLICE }, (_, q) => glyphAt(q))

const STILLNESS = "(prefers-reduced-motion: reduce)"
const IDLE_RESUME = 8
const LABEL =
  "A circuit drawn as a bench of wires. From the back: a 3-qubit index register with a bar chart of its amplitudes beside it, a 4-qubit lookup output register, 8 of the 108 system qubits, and the phase-estimation control qubit. Each qubit is a puck at the start of its wire: hollow for 0, filled for 1, grey when in superposition. Four gate blocks sit on the wires they act on, PREPARE, SELECT, PREPARE dagger and REFLECT and light up in turn while the pucks and bars change; whatever is changing right now is drawn in green."

const PUCK_LIST = [
  ...PUCKS.index.map((paths, i) => ({ id: `i${String(i)}`, paths })),
  ...PUCKS.output.map((paths, i) => ({ id: `o${String(i)}`, paths })),
  ...PUCKS.system.map((paths, i) => ({ id: `s${String(i)}`, paths })),
  { id: "c", paths: PUCKS.control },
]
const REGISTER_LABELS = [
  ["index", LABELS.index],
  ["QROM out", LABELS.output],
  ["system 8/108", LABELS.system],
  ["PE control", LABELS.control],
] as const

const follow = (current: number, target: number, dt: number, seconds: number, calm: boolean) => {
  if (calm) return target
  const next = current + (target - current) * (1 - Math.exp(-dt / seconds))
  return Math.abs(target - next) < 1e-3 ? target : next
}

type Mode = "tour" | "manual" | "paused"

/** Screen fraction of each station's centre, for mapping the pointer onto the line. */
const STATION_FRACTION = GATE_X.map((x) => at([x, 20, 0])[0] / WIDTH)

const stationNear = (fraction: number) => {
  let best = 0
  for (const [index, value] of STATION_FRACTION.entries()) {
    if (Math.abs(value - fraction) < Math.abs((STATION_FRACTION[best] ?? 0) - fraction))
      best = index
  }
  return best
}

export function WalkLine({ onStation }: { onStation?: (station: number) => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const readoutRef = useRef<HTMLSpanElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const captionRef = useRef<HTMLParagraphElement>(null)
  const [station, setStation] = useState(0)
  const [shownMode, setShownMode] = useState<Mode>("tour")
  const still = useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(STILLNESS)
      query.addEventListener("change", changed)
      return () => {
        query.removeEventListener("change", changed)
      }
    },
    () => window.matchMedia(STILLNESS).matches,
    () => false,
  )

  const stateRef = useRef<{
    clock: number
    mode: Mode
    end: number
    idle: number
    x: number
    station: number
    visible: boolean
    frame: number
    last: number
  }>({
    clock: 0,
    mode: "tour",
    end: 0,
    idle: 0,
    x: poseAt(0).x,
    station: 0,
    visible: false,
    frame: 0,
    last: 0,
  })

  const setMode = useCallback((next: Mode) => {
    stateRef.current.mode = next
    setShownMode(next)
  }, [])

  const draw = useCallback(
    (pose: Pose) => {
      const node = svgRef.current
      if (!node) return
      const s = stateRef.current
      const set = (selector: string, name: string, value: string) => {
        const el = node.querySelector(selector)
        if (el && el.getAttribute(name) !== value) el.setAttribute(name, value)
      }
      const flag = (selector: string, name: string, on: boolean) => {
        node.querySelector(selector)?.toggleAttribute(name, on)
      }
      const state = (v: number) => (v > 0.75 ? "1" : v > 0.25 ? "s" : "0")
      for (const [i, level] of pose.bars.entries()) {
        paintSolid(node.querySelector(`[data-bar="${String(i)}"]`), barOf(i, level))
        flag(`[data-bar="${String(i)}"]`, "data-hot", pose.hot.bars[i] ?? false)
        flag(`[data-bar-label="${String(i)}"]`, "data-hot", pose.hot.bars[i] ?? false)
      }
      const [mx, my] = barTopAt(0, pose.bars[0] ?? 0)
      set("[data-minus]", "x", mx.toFixed(1))
      set("[data-minus]", "y", my.toFixed(1))
      set("[data-minus]", "opacity", pose.minus ? "1" : "0")
      flag('[data-bar="0"]', "data-neg", pose.minus)
      for (const [i, v] of pose.index.entries()) {
        set(`[data-q="i${String(i)}"]`, "data-v", state(v))
        flag(`[data-q="i${String(i)}"]`, "data-hot", pose.hot.index)
      }
      for (const [i, v] of pose.output.entries()) {
        set(`[data-q="o${String(i)}"]`, "data-v", state(v))
        flag(`[data-q="o${String(i)}"]`, "data-hot", pose.hot.output[i] ?? false)
      }
      set("[data-out-band]", "opacity", (0.25 + 0.75 * pose.outputLive).toFixed(2))
      for (const [i, v] of pose.system.entries()) {
        set(`[data-q="s${String(i)}"]`, "data-v", state(v))
        flag(`[data-q="s${String(i)}"]`, "data-hot", pose.hot.system[i] ?? false)
        const glyph = node.querySelector(`[data-glyph="${String(i)}"]`)
        const text = pose.glyphs[i] ?? ""
        if (glyph && glyph.textContent !== text) glyph.textContent = text
      }
      flag("[data-control]", "data-hot", pose.hot.control)
      flag('[data-q="c"]', "data-hot", pose.hot.control)
      for (let k = 0; k < STATIONS.length; k++) {
        flag(`[data-gate="${String(k)}"]`, "data-hot", pose.phase === "work" && pose.station === k)
      }
      const text = readoutOf(pose)
      if (readoutRef.current && readoutRef.current.textContent !== text)
        readoutRef.current.textContent = text
      if (captionRef.current && captionRef.current.textContent !== pose.caption)
        captionRef.current.textContent = pose.caption
      const shown = Math.min(pose.station, STATIONS.length - 1)
      if (shown !== s.station) {
        s.station = shown
        setStation(shown)
        onStation?.(shown)
      }
    },
    [onStation],
  )

  const tickRef = useRef<((now: number) => void) | null>(null)
  const tick = useCallback(
    (now: number) => {
      const s = stateRef.current
      const dt = s.last > 0 ? Math.min((now - s.last) / 1000, 1 / 30) : 1 / 60
      s.last = now
      const calm = window.matchMedia(STILLNESS).matches
      if (s.mode === "tour") s.clock = (s.clock + dt) % LOOP
      else if (s.mode === "manual") {
        s.clock = calm ? s.end : Math.min(s.end, s.clock + dt)
        s.idle += dt
        if (!calm && s.idle > IDLE_RESUME) setMode("tour")
      }
      const pose = poseAt(s.clock)
      const jump = pose.x < s.x - 100
      s.x = jump ? pose.x : follow(s.x, pose.x, dt, 0.12, calm)
      draw(pose)
      const settled =
        s.mode !== "tour" && s.x === pose.x && (calm || s.mode === "paused" || s.clock >= s.end)
      const keep = s.visible && (!settled || (s.mode === "manual" && !calm))
      const next = tickRef.current
      s.frame = keep && next !== null ? requestAnimationFrame(next) : 0
    },
    [draw, setMode],
  )
  useEffect(() => {
    tickRef.current = tick
  }, [tick])

  const kick = useCallback(() => {
    const s = stateRef.current
    const next = tickRef.current
    if (s.frame !== 0 || !s.visible || next === null) return
    s.last = 0
    s.frame = requestAnimationFrame(next)
  }, [])

  const goTo = useCallback(
    (k: number) => {
      const s = stateRef.current
      const [, end] = workSpan(k)
      const current = Math.min(poseAt(s.clock).station, STATIONS.length - 1)
      if (s.mode !== "manual" || current !== k || s.clock > end) s.clock = arriveAt(k)
      s.end = end - 1e-3
      s.idle = 0
      setMode("manual")
      kick()
    },
    [kick, setMode],
  )

  useEffect(() => {
    const query = window.matchMedia(STILLNESS)
    const apply = () => {
      const s = stateRef.current
      if (query.matches && s.mode === "tour") {
        s.end = workSpan(1)[1] - 1e-3
        s.clock = s.end
        setMode("manual")
      }
      draw(poseAt(s.clock))
      kick()
    }
    apply()
    query.addEventListener("change", apply)
    return () => {
      query.removeEventListener("change", apply)
    }
  }, [draw, kick, setMode])

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const s = stateRef.current
    const observer = new IntersectionObserver(
      (entries) => {
        s.visible = Boolean(entries.at(-1)?.isIntersecting)
        if (s.visible) kick()
      },
      { rootMargin: "120px 0px" },
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(s.frame)
      s.frame = 0
    }
  }, [kick])

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch" && event.type === "pointermove") return
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width <= 0) return
    const k = stationNear((event.clientX - box.left) / box.width)
    const s = stateRef.current
    if (s.mode === "manual" && Math.min(poseAt(s.clock).station, 3) === k) {
      s.idle = 0
      return
    }
    goTo(k)
  }

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const s = stateRef.current
    const current = Math.min(poseAt(s.clock).station, STATIONS.length - 1)
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      goTo((current + 1) % STATIONS.length)
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      goTo((current + STATIONS.length - 1) % STATIONS.length)
    else if (event.key === "Home") goTo(0)
    else if (event.key === "End") goTo(STATIONS.length - 1)
    else if (event.key === " " || event.key === "Enter") togglePlay()
    else return
    event.preventDefault()
  }

  const togglePlay = () => {
    const s = stateRef.current
    if (s.mode === "tour") setMode("paused")
    else {
      if (s.clock >= LOOP - 0.05) s.clock = 0
      setMode("tour")
    }
    kick()
  }

  const first = poseAt(0)
  return (
    <figure className="overflow-hidden rounded-2xl border border-line">
      <div className="relative px-1 pt-4 pb-10 sm:px-4">
        <div className="flex items-baseline justify-between gap-4 px-3">
          <span className="font-mono text-[11px] text-fg-muted">Fig 5</span>
          <span className="font-mono text-[11px] tracking-[0.1em] text-fg-faint uppercase">
            One walk step
          </span>
        </div>
        <p
          ref={captionRef}
          className="mt-3 min-h-[3.2em] px-3 text-base leading-snug text-fg sm:text-lg"
          aria-hidden
        >
          {first.caption}
        </p>
        <span className="absolute bottom-3 left-4 hidden font-mono text-[11px] tracking-[0.1em] text-fg-faint uppercase sm:block">
          Hover a gate · ← →
        </span>
        <span
          ref={readoutRef}
          className="absolute right-4 bottom-3 font-mono text-[11px] text-fg-faint tabular-nums"
          aria-hidden
        >
          {readoutOf(first)}
        </span>
        <div
          ref={rootRef}
          className="walk-fig"
          tabIndex={0}
          role="slider"
          aria-valuemin={1}
          aria-valuemax={STATIONS.length}
          aria-valuenow={station + 1}
          aria-valuetext={`Gate ${String(station + 1)} of ${String(STATIONS.length)}: ${STATIONS[station]?.name ?? ""}`}
          aria-label={`One controlled walk step acting on its qubits. Use the arrow keys to move between gates and Space to play or pause. Now at ${STATIONS[station]?.name ?? ""}.`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onKeyDown={onKey}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
            role="img"
            aria-label={LABEL}
          >
            <path className="iso-halo" d={BASE_ART.halo} />
            <Solid paths={BASE_ART.slab} tone="mid" inner={BASE_ART.seam} />
            <Line d={BASE_ART.groove} tone="faint" />
            <Dots points={BASE_ART.screws} size={0.6} tone="mid" />
            <Solid paths={HIST_ART.plate} tone="mid" inner={HIST_ART.seam} />
            <Line d={HIST_ART.wells} tone="lo" />
            {WIRES.index.map((paths, i) => (
              <Solid key={i} paths={paths} tone="mid" crease="none" />
            ))}
            <g data-out-band="">
              {WIRES.output.map((paths, i) => (
                <Solid key={i} paths={paths} tone="mid" crease="none" />
              ))}
            </g>
            {WIRES.system.map((paths, i) => (
              <Solid key={i} paths={paths} tone="mid" crease="none" />
            ))}
            {WIRES.control.map((paths, i) => (
              <Solid key={i} paths={paths} tone="mid" crease="none" />
            ))}
            {WIRES.ends.map((paths, i) => (
              <Solid key={i} paths={paths} tone="mid" />
            ))}
            <g data-control="">
              <Line d={CONTROL_ART.line} tone="mid" />
              <Line d={CONTROL_ART.rings} tone="mid" />
              <Dots points={CONTROL_ART.dots} size={1.6} tone="hi" />
            </g>

            {AMPLITUDES.map((_, i) => (
              <g key={i} data-bar={i}>
                <SolidSlot tone="hi" />
              </g>
            ))}
            {PUCK_LIST.map(({ id, paths }) => (
              <g key={id} data-q={id} data-v={id === "c" ? "1" : "0"} className="walk-puck">
                <Solid paths={paths} tone="hi" crease="lo" />
              </g>
            ))}
            {GATES.map((gate, k) => (
              <g key={k} data-gate={k} className="walk-gate">
                <path className="iso-halo" d={gate.halo} />
                <Solid paths={gate.block} tone="mid" />
                <Line d={gate.inset} tone="lo" />
                <text
                  className="walk-gate-name"
                  x={gate.label[0].toFixed(1)}
                  y={gate.label[1].toFixed(1)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  {STATIONS[k]?.name}
                </text>
                <text
                  className="walk-cost"
                  x={gate.cost[0].toFixed(1)}
                  y={gate.cost[1].toFixed(1)}
                  textAnchor="middle"
                >
                  {`+${String(STATIONS[k]?.chips ?? 0)} Toffolis`}
                </text>
              </g>
            ))}
            {GLYPHS.map(([x, y], q) => (
              <text
                key={q}
                data-glyph={q}
                className="walk-glyph"
                x={x.toFixed(1)}
                y={y.toFixed(1)}
                dominantBaseline="middle"
              />
            ))}
            {AMPLITUDES.map((_, i) => {
              const [x, y] = barLabelAt(i)
              return (
                <text
                  key={i}
                  data-bar-label={i}
                  className="walk-small"
                  x={x.toFixed(1)}
                  y={y.toFixed(1)}
                  textAnchor="middle"
                >
                  {String(i)}
                </text>
              )
            })}
            <text data-minus="" className="walk-minus" textAnchor="middle" opacity={0}>
              −
            </text>
            {REGISTER_LABELS.map(([text, [x, y]]) => (
              <text
                key={text}
                className="walk-label"
                x={x.toFixed(1)}
                y={y.toFixed(1)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {text}
              </text>
            ))}
          </svg>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
        {STATIONS.map((item, k) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              goTo(k)
            }}
            aria-pressed={station === k}
            className={cn(
              "rounded-full border px-3 py-1 font-mono text-[11px] transition-colors",
              station === k
                ? "border-line-strong bg-surface text-fg"
                : "border-line text-fg-muted hover:text-fg",
            )}
          >
            {String(k + 1)} · {item.name}
          </button>
        ))}
        <button
          type="button"
          onClick={togglePlay}
          className="ml-auto rounded-full border border-line px-3 py-1 font-mono text-[11px] text-fg-muted transition-colors hover:text-fg"
        >
          {shownMode === "tour" ? "Pause" : still ? "Play (reduced motion)" : "Play"}
        </button>
      </div>
    </figure>
  )
}
