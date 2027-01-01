"use client"
/* eslint-disable @eslint-react/no-array-index-key -- painter slots are positional by design */
import "./turbine.css"

import { useEffect, useMemo, useRef } from "react"

import type { TurbineDesign } from "./design"
import { buildRotorScene, buildSectionScene, framePaths, SHADE_LEVELS, type Prim } from "./geometry"

const LEVELS = Array.from({ length: SHADE_LEVELS }, (_, i) => i)
/** Shade level k: the kit's lit face mixed toward its darkest shade. */
const shadeFill = (k: number) =>
  `color-mix(in oklab, var(--tf-dark) ${String(Math.round((k / (SHADE_LEVELS - 1)) * 100))}%, var(--tf-lit))`

export type { TurbineDesign, TurbineHubSegment, TurbineRow, TurbineSection } from "./design"

export type TurbineView = "rotor" | "section"

/** Display period: real speed scaled ×1/50 (600 rpm → 5 s per turn), clamped to stay calm. */
function secondsPerTurn(rpm: number | undefined) {
  return rpm === undefined || !Number.isFinite(rpm) || rpm <= 0
    ? 6
    : Math.min(20, Math.max(1.5, 3000 / rpm))
}

/** Static first-frame rotor angle (deterministic on server and client). */
const START_THETA = 0

export function TurbineFigure({
  design,
  rpm,
  className,
  view = "rotor",
}: {
  design: TurbineDesign
  rpm?: number
  className?: string
  view?: TurbineView
}) {
  return view === "section" ? (
    <SectionFigure design={design} className={className} />
  ) : (
    <RotorFigure design={design} rpm={rpm} className={className} />
  )
}

const label = (design: TurbineDesign) => {
  const rows = design.rows
    .map((r) => `${String(r.blade_count)}-blade ${r.kind} “${r.name}”`)
    .join(", ")
  return `${design.name}: Ø${String(Math.round(design.runner_diameter_m * 1000))} mm runner, hub ratio ${String(design.hub_ratio)}, ${rows}`
}

interface Palette {
  tones: string[]
  ink: string
  accent: string
  seam: string
}

function readPalette(probe: SVGGElement): Palette {
  const get = (k: string, prop: "fill" | "stroke") => {
    const el = probe.querySelector(`[data-p="${k}"]`)
    return el === null ? "#888" : getComputedStyle(el)[prop]
  }
  return {
    tones: LEVELS.map((k) => get(String(k), "fill")),
    ink: get("ol", "stroke"),
    accent: get("le", "stroke"),
    seam: get("seam", "stroke"),
  }
}

function drawFrame(ctx: CanvasRenderingContext2D, prims: Prim[], palette: Palette, px: number) {
  const segs = (list: number[]) => {
    for (let i = 0; i < list.length; i += 4) {
      ctx.moveTo(list[i] ?? 0, list[i + 1] ?? 0)
      ctx.lineTo(list[i + 2] ?? 0, list[i + 3] ?? 0)
    }
  }
  let i = 0
  while (i < prims.length) {
    const tone = prims[i]?.tone ?? 0
    let j = i
    ctx.beginPath()
    while (j < prims.length && prims[j]?.tone === tone) {
      const poly = prims[j]?.poly ?? []
      for (let k = 0; k < poly.length; k += 2) {
        if (k === 0) ctx.moveTo(poly[k] ?? 0, poly[k + 1] ?? 0)
        else ctx.lineTo(poly[k] ?? 0, poly[k + 1] ?? 0)
      }
      ctx.closePath()
      j++
    }
    const color = palette.tones[tone] ?? "#888"
    ctx.fillStyle = color
    ctx.strokeStyle = color
    ctx.lineWidth = 0.6 * px
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    for (let k = i; k < j; k++) segs(prims[k]?.seam ?? [])
    ctx.strokeStyle = palette.seam
    ctx.lineWidth = 0.7 * px
    ctx.stroke()
    ctx.beginPath()
    for (let k = i; k < j; k++) segs(prims[k]?.lines ?? [])
    ctx.strokeStyle = palette.ink
    ctx.lineWidth = 0.8 * px
    ctx.stroke()
    ctx.beginPath()
    for (let k = i; k < j; k++) segs(prims[k]?.accent ?? [])
    ctx.strokeStyle = palette.accent
    ctx.lineWidth = 1.4 * px
    ctx.stroke()
    i = j
  }
}

function RotorFigure({
  design,
  rpm,
  className,
}: {
  design: TurbineDesign
  rpm: number | undefined
  className: string | undefined
}) {
  const scene = useMemo(() => buildRotorScene(design), [design])
  const runs = useMemo(() => framePaths(scene.frame(START_THETA)), [scene])
  const rootRef = useRef<HTMLDivElement>(null)
  const period = secondsPerTurn(rpm)

  useEffect(() => {
    const root = rootRef.current
    const canvas = root?.querySelector("canvas")
    const svg = root?.querySelector<SVGSVGElement>("svg[data-frame]")
    const probe = root?.querySelector<SVGGElement>("g[data-probe]")
    const ctx = canvas?.getContext("2d")
    if (!root || !canvas || !svg || !probe || !ctx) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    const [vx, vy, vw] = scene.viewBox.split(" ").map(Number) as [number, number, number]
    let raf = 0
    let visible = false
    let theta = START_THETA
    let last = 0
    let frames = 0
    let palette = readPalette(probe)
    let scale = 1
    const omega = (Math.PI * 2) / period

    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio > 0 ? window.devicePixelRatio : 1)
      const w = svg.clientWidth
      const h = svg.clientHeight
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      scale = (w / vw) * dpr
    }
    const paint = () => {
      if (frames++ % 30 === 0) palette = readPalette(probe)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.setTransform(scale, 0, 0, scale, -vx * scale, -vy * scale)
      ctx.lineJoin = "round"
      ctx.lineCap = "round"
      const dpr = Math.min(2, window.devicePixelRatio > 0 ? window.devicePixelRatio : 1)
      drawFrame(ctx, scene.frame(theta), palette, dpr / scale)
    }
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (last === 0) last = now
      const dt = Math.min(0.1, (now - last) / 1000)
      if (dt < 1 / 40) return
      last = now
      theta = (theta + omega * dt) % (Math.PI * 2)
      paint()
    }
    const start = () => {
      if (raf !== 0 || reduce.matches || !visible) return
      fit()
      paint()
      root.dataset["live"] = ""
      last = 0
      raf = requestAnimationFrame(tick)
    }
    const stop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const io = new IntersectionObserver((entries) => {
      visible = entries.some((e) => e.isIntersecting)
      if (visible) start()
      else stop()
    })
    io.observe(root)
    const ro = new ResizeObserver(() => {
      if (raf !== 0) {
        fit()
        paint()
      }
    })
    ro.observe(svg)
    const onMotion = () => {
      if (reduce.matches) {
        stop()
        delete root.dataset["live"]
      } else start()
    }
    reduce.addEventListener("change", onMotion)
    return () => {
      stop()
      io.disconnect()
      ro.disconnect()
      reduce.removeEventListener("change", onMotion)
    }
  }, [scene, period])

  // Static first frame (SSR and reduced motion) is SVG; the live frames go to a canvas on top.
  return (
    <div
      ref={rootRef}
      className={className === undefined ? "tf tf-rotor" : `tf tf-rotor ${className}`}
    >
      <svg viewBox={scene.viewBox} role="img" aria-label={label(design)}>
        <path className="tf-guide" d={scene.axis} />
        <path className="tf-bore" d={scene.casing} />
      </svg>
      <svg viewBox={scene.viewBox} aria-hidden="true" data-frame="">
        <g data-probe="" style={{ display: "none" }}>
          {LEVELS.map((t) => (
            <path key={t} data-p={t} style={{ fill: shadeFill(t) }} />
          ))}
          <path data-p="ol" className="tf-ol" />
          <path data-p="le" className="tf-le" />
          <path data-p="seam" className="tf-seam" />
        </g>
        <g className="tf-static">
          {runs.map((r, i) => (
            <g key={i}>
              <path
                className="tf-face"
                style={{ fill: shadeFill(r.tone), stroke: shadeFill(r.tone) }}
                d={r.fill}
              />
              {r.seam === "" ? null : <path className="tf-seam" d={r.seam} />}
              {r.lines === "" ? null : <path className="tf-ol" d={r.lines} />}
              {r.accent === "" ? null : <path className="tf-le" d={r.accent} />}
            </g>
          ))}
        </g>
      </svg>
      <canvas aria-hidden="true" />
    </div>
  )
}

function SectionFigure({
  design,
  className,
}: {
  design: TurbineDesign
  className: string | undefined
}) {
  const scene = useMemo(() => buildSectionScene(design), [design])
  return (
    <div className={className === undefined ? "tf" : `tf ${className}`}>
      <svg viewBox={scene.viewBox} role="img" aria-label={`Meridional section — ${label(design)}`}>
        <path className="tf-guide" d={scene.axis} />
        {scene.shapes.map((s, i) => (
          <path key={i} className={`tf-${s.kind}`} d={s.d} />
        ))}
        <path className="tf-seam" d={scene.seams} />
        <path className="tf-le" d={scene.leading} />
        <path className="tf-dim" d={scene.dims} />
        {scene.labels.map((l, i) => (
          <text
            key={i}
            x={l.x}
            y={l.y}
            fontSize={scene.font}
            textAnchor={l.anchor}
            dominantBaseline="middle"
            className={l.minor === true ? "tf-minor" : undefined}
            transform={
              l.rotate === undefined
                ? undefined
                : `rotate(${String(l.rotate)} ${String(l.x)} ${String(l.y)})`
            }
          >
            {l.text}
          </text>
        ))}
      </svg>
    </div>
  )
}
