"use client"

import { SegmentedControl } from "@autoresearch/ui/components/segmented-control"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { Download } from "lucide-react"
import { useId, useRef, useState } from "react"

import type { IbexChallenge, TimingPath } from "@/data/ibex/source"

import pcb from "../../data/content/ibex/pcb.json"

/*
 * The Ibex core as a circuit board. The board is designed in tscircuit (tools/ibex-pcb): real
 * footprints, buses routed by its autorouter. It is an illustration; the core is one die, not nine
 * packages. The critical path is data: it runs along the routed traces from the block the timing
 * report starts in, every bead is one logic gate on the worst path, and the ruler places each gate
 * at its arrival time.
 *
 * Drawn in millimetres. Each theme has its own palette (a navy board at night, a white one by
 * day); saving bakes the current one into the PNG.
 */

type Pt = readonly [number, number]

interface Segment {
  pts: Pt[]
  inside: boolean
}

const BOARD = pcb.board
const W = BOARD.w
const H = BOARD.h

const SANS = "var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif"
const MONO = "var(--font-geist-mono), ui-monospace, Menlo, monospace"

const css = (k: string) => `
.${k} {
  --pb-board: oklch(0.975 0.01 90);
  --pb-edge: oklch(0.3 0.05 262 / 0.35);
  --pb-grid: oklch(0.3 0.05 262 / 0.08);
  --pb-cu-top: oklch(0.8 0.055 250);
  --pb-cu-bottom: oklch(0.88 0.035 250);
  --pb-pad: oklch(0.76 0.1 78);
  --pb-drill: oklch(0.975 0.01 90);
  --pb-silk: oklch(0.28 0.05 262);
  --pb-silk-dim: oklch(0.5 0.04 262);
  --pb-hot: oklch(0.6 0.2 33);
  --pb-ref: oklch(0.36 0.06 262);
  --pb-glow: 0.2;
}
[data-theme="dark"] .${k} {
  --pb-board: oklch(0.21 0.045 262);
  --pb-edge: oklch(0.88 0.06 90 / 0.5);
  --pb-grid: oklch(0.95 0.02 88 / 0.06);
  --pb-cu-top: oklch(0.52 0.11 256);
  --pb-cu-bottom: oklch(0.38 0.08 262);
  --pb-pad: oklch(0.8 0.11 82);
  --pb-drill: oklch(0.16 0.035 262);
  --pb-silk: oklch(0.94 0.03 92);
  --pb-silk-dim: oklch(0.72 0.04 92);
  --pb-hot: oklch(0.8 0.15 60);
  --pb-ref: oklch(0.86 0.05 230);
  --pb-glow: 0.45;
}`

const d = (pts: readonly Pt[]) =>
  pts.map((p, i) => `${i === 0 ? "M" : "L"} ${String(p[0])} ${String(p[1])}`).join(" ")

const round2 = (v: number) => Math.round(v * 100) / 100

/** One gate per logic stage: the flip-flop's clock and output pins count once. */
function gates(path: TimingPath | null) {
  const out: { inst: string; at: number }[] = []
  for (const g of path?.gates ?? []) {
    const inst = g.pin.split("/")[0] ?? g.pin
    const last = out.at(-1)
    if (last?.inst === inst) last.at = g.at
    else out.push({ inst, at: g.at })
  }
  return out
}

/** The point a fraction `t` of the way along a polyline. */
function along(pts: readonly Pt[], t: number): Pt {
  const lens = pts.slice(1).map((p, i) => {
    const q = pts[i] ?? p
    return Math.hypot(p[0] - q[0], p[1] - q[1])
  })
  let left = Math.max(0, Math.min(1, t)) * lens.reduce((a, b) => a + b, 0)
  for (const [i, len] of lens.entries()) {
    const a = pts[i]
    const b = pts[i + 1]
    if (a === undefined || b === undefined) break
    if (left <= len) {
      const f = len === 0 ? 0 : left / len
      return [round2(a[0] + (b[0] - a[0]) * f), round2(a[1] + (b[1] - a[1]) * f)]
    }
    left -= len
  }
  return pts.at(-1) ?? [0, 0]
}

/** A polyline shifted sideways by `dist`, so two routes over the same copper run side by side. */
function offset(pts: readonly Pt[], dist: number): Pt[] {
  const clean = pts.filter((p, i) => {
    const q = pts[i - 1]
    return q?.[0] !== p[0] || q[1] !== p[1]
  })
  const normal = (a: Pt, b: Pt): Pt => {
    const len = Math.max(1e-9, Math.hypot(b[0] - a[0], b[1] - a[1]))
    return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
  }
  return clean.map((p, i) => {
    const prev = clean[i - 1]
    const next = clean[i + 1]
    const into = prev === undefined ? null : normal(prev, p)
    const out = next === undefined ? null : normal(p, next)
    const a = into ?? out ?? [0, 0]
    const b = out ?? a
    const mx = a[0] + b[0]
    const my = a[1] + b[1]
    const ml = Math.max(1e-9, Math.hypot(mx, my))
    const ux = mx / ml
    const uy = my / ml
    const cos = Math.max(0.5, ux * a[0] + uy * a[1])
    return [round2(p[0] + (ux * dist) / cos), round2(p[1] + (uy * dist) / cos)] as Pt
  })
}

const asPts = (pts: number[][]): Pt[] => pts.map((p) => [p[0] ?? 0, p[1] ?? 0] as const)
const CHAINS = {
  reference: pcb.chains.reference.map((s) => ({ pts: asPts(s.pts), inside: s.inside })),
  candidate: pcb.chains.candidate.map((s) => ({ pts: asPts(s.pts), inside: s.inside })),
}

/** The copper, pads and silkscreen: static, drawn once. */
function BoardArt({ k }: { k: string }) {
  return (
    <g>
      <rect width={W} height={H} rx="2.5" fill="var(--pb-board)" />
      <rect width={W} height={H} rx="2.5" fill={`url(#grid-${k})`} />
      <rect
        x="0.4"
        y="0.4"
        width={W - 0.8}
        height={H - 0.8}
        rx="2.2"
        fill="none"
        stroke="var(--pb-edge)"
        strokeWidth="0.18"
      />
      {(["bottom", "top"] as const).map((layer) => (
        <g key={layer} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {pcb.copper
            .filter((c) => c.layer === layer)
            .map((c, i) => (
              <path
                key={`${layer}${String(i)}`}
                d={d(asPts(c.pts))}
                stroke={layer === "top" ? "var(--pb-cu-top)" : "var(--pb-cu-bottom)"}
                strokeWidth={c.w}
              />
            ))}
        </g>
      ))}
      {pcb.vias.map((v, i) => (
        <g key={`v${String(i)}`}>
          <circle cx={v.x} cy={v.y} r={v.outer / 2} fill="var(--pb-cu-top)" />
          <circle cx={v.x} cy={v.y} r={v.d / 2} fill="var(--pb-drill)" />
        </g>
      ))}
      {pcb.pads.map((p, i) =>
        p.shape === "circle" ? (
          <circle key={`p${String(i)}`} cx={p.x} cy={p.y} r={p.r ?? 0.3} fill="var(--pb-pad)" />
        ) : (
          <rect
            key={`p${String(i)}`}
            x={round2(p.x - (p.w ?? 0) / 2)}
            y={round2(p.y - (p.h ?? 0) / 2)}
            width={p.w ?? 0}
            height={p.h ?? 0}
            rx={round2(Math.min(p.w ?? 0, p.h ?? 0) * 0.2)}
            fill="var(--pb-pad)"
          />
        ),
      )}
      {pcb.holes.map((h, i) => (
        <g key={`h${String(i)}`}>
          {h.square ? (
            <rect
              x={round2(h.x - h.outer / 2)}
              y={round2(h.y - h.outer / 2)}
              width={h.outer}
              height={h.outer}
              rx="0.15"
              fill="var(--pb-pad)"
            />
          ) : (
            <circle cx={h.x} cy={h.y} r={h.outer / 2 + 0.12} fill="var(--pb-pad)" />
          )}
          <circle cx={h.x} cy={h.y} r={h.d / 2 - 0.15} fill="var(--pb-drill)" />
        </g>
      ))}
      {pcb.mounts.map((m, i) => (
        <g key={`m${String(i)}`}>
          <circle cx={m.x} cy={m.y} r={m.d / 2 + 0.9} fill="var(--pb-pad)" opacity="0.9" />
          <circle cx={m.x} cy={m.y} r={m.d / 2} fill="var(--pb-drill)" />
        </g>
      ))}
      <g fill="none" stroke="var(--pb-silk)" strokeLinecap="round" strokeLinejoin="round">
        {pcb.silk.map((s, i) => (
          <path key={`s${String(i)}`} d={d(asPts(s.pts))} strokeWidth={Math.max(0.15, s.w)} />
        ))}
      </g>
      {pcb.labels.map((t, i) => (
        <text
          key={`l${String(i)}`}
          x={t.x}
          y={t.y}
          transform={
            t.rotation === 0
              ? undefined
              : `rotate(${String(-t.rotation)} ${String(t.x)} ${String(t.y)})`
          }
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily={MONO}
          fontSize={Math.max(0.9, t.size)}
          fill="var(--pb-silk)"
        >
          {t.text}
        </text>
      ))}
      {pcb.parts.map((p) =>
        p.block === null ? null : (
          <text
            key={`b${p.name}`}
            x={p.x}
            y={round2(p.y + p.h / 2 + 2.2)}
            textAnchor="middle"
            fontFamily={MONO}
            fontSize="1.25"
            letterSpacing="0.22"
            fill="var(--pb-silk-dim)"
            stroke="var(--pb-board)"
            strokeWidth="0.6"
            paintOrder="stroke"
          >
            {p.block}
          </text>
        ),
      )}
    </g>
  )
}

export function IbexBoard({ challenge }: { challenge: IbexChallenge }) {
  const reactId = useId()
  const k = `pb${reactId.replace(/[^a-zA-Z0-9]/g, "")}`
  const svgRef = useRef<SVGSVGElement>(null)
  const paths = challenge.criticalPaths.alu
  const ref = paths?.reference ?? null
  const cand = paths?.candidate ?? null
  const [mode, setMode] = useState<"race" | "reference" | "candidate">("race")
  if (ref === null || cand === null || paths === undefined) return null

  const refGates = gates(ref)
  const candGates = gates(cand)
  const refArrival = ref.arrivalNs ?? refGates.at(-1)?.at ?? 0
  const candArrival = cand.arrivalNs ?? candGates.at(-1)?.at ?? 0
  const external = ref.externalNs ?? 0
  const run = challenge.runs.find((r) => r.runId === paths.runId && r.id === paths.candidateId)
  const improvement = run?.improvement ?? null
  // 1.6 s of screen time per nanosecond: the faster path visibly wins.
  const pace = 1.6
  const clock = 4

  const line = (segs: Segment[]) => segs.flatMap((s, i) => (i === 0 ? s.pts : s.pts.slice(1)))
  const refRoute = {
    key: "reference",
    show: mode !== "candidate",
    segs: CHAINS.reference.map((s) => ({ ...s, pts: offset(s.pts, 0.7) })),
    g: refGates,
    arrival: refArrival,
    color: "var(--pb-ref)",
    hero: false,
  }
  const candRoute = {
    key: "candidate",
    show: mode !== "reference",
    segs: CHAINS.candidate,
    g: candGates,
    arrival: candArrival,
    color: "var(--pb-hot)",
    hero: true,
  }
  const routes = [refRoute, candRoute]

  // The timing ruler, along the bottom of the board.
  const rx0 = 14
  const rx1 = 82
  const rt = (ns: number) => round2(rx0 + (ns / clock) * (rx1 - rx0))
  const rows = [
    { r: refRoute, y: 70.2 },
    { r: candRoute, y: 73.8 },
  ]
  const stats = [
    { k: "DELAY", unit: "ns", a: run?.baseline.delayNs ?? null, b: run?.candidate.delayNs ?? null },
    {
      k: "AREA",
      unit: "kGE",
      a: run?.baseline.areaKge ?? null,
      b: run?.candidate.areaKge ?? null,
    },
    { k: "GATES", unit: "", a: refGates.length, b: candGates.length },
  ]
  const tx = 89

  const save = () => {
    const svg = svgRef.current
    if (svg === null) return
    // Bake the current theme into the file, so the image renders on its own.
    const style = getComputedStyle(svg)
    const resolve = (text: string): string =>
      text.replace(/var\((--[a-z0-9-]+)\)/gi, (_, name: string) =>
        resolve(style.getPropertyValue(name).trim().replace(/"/g, "'")),
      )
    const xml = resolve(new XMLSerializer().serializeToString(svg))
    const img = new Image()
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }))
    img.onload = () => {
      const px = 24
      const canvas = document.createElement("canvas")
      canvas.width = W * px
      canvas.height = H * px
      const ctx = canvas.getContext("2d")
      if (ctx === null) return
      ctx.drawImage(img, 0, 0, W * px, H * px)
      URL.revokeObjectURL(url)
      canvas.toBlob((blob) => {
        if (blob === null) return
        const a = document.createElement("a")
        a.href = URL.createObjectURL(blob)
        a.download = `ibex-${paths.candidateId}-board.png`
        a.click()
      }, "image/png")
    }
    img.src = url
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-2xl text-sm text-fg-muted">
          The Ibex core as a board, designed in tscircuit. The glowing trace is the slowest path
          through the core from the timing report: each bead is one logic gate, and the ruler places
          every gate at its arrival time. Race them: both signals move at the same speed.
        </p>
        <div className="flex items-center gap-2">
          <SegmentedControl
            aria-label="Path"
            size="sm"
            value={mode}
            onValueChange={setMode}
            options={[
              { value: "race", label: "Race" },
              { value: "reference", label: "Reference" },
              { value: "candidate", label: paths.candidateId },
            ]}
          />
          <button
            type="button"
            onClick={save}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 text-xs text-fg-muted transition-colors hover:text-fg"
          >
            <Download className="size-3.5" aria-hidden />
            Save image
          </button>
        </div>
      </div>
      <svg
        ref={svgRef}
        className={`${k} block h-auto w-full`}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${String(W)} ${String(H)}`}
        role="img"
        aria-label={`Ibex drawn as a circuit board. Worst timing path: ${formatNumber(refArrival + external, 2)} ns through ${String(refGates.length)} gates in the reference, ${formatNumber(candArrival + external, 2)} ns through ${String(candGates.length)} gates in ${paths.candidateId}.`}
      >
        <style>{css(k)}</style>
        <defs>
          <pattern id={`grid-${k}`} width="2.54" height="2.54" patternUnits="userSpaceOnUse">
            <circle cx="0.1" cy="0.1" r="0.09" fill="var(--pb-grid)" />
          </pattern>
          <filter id={`glow-${k}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="0.6" />
          </filter>
        </defs>

        <BoardArt k={k} />

        {/* The critical paths, along the routed copper. */}
        {routes.map((r) => {
          if (!r.show) return null
          const all = line(r.segs)
          return (
            <g key={r.key}>
              {r.hero ? (
                <path
                  d={d(all)}
                  fill="none"
                  stroke={r.color}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                  opacity="var(--pb-glow)"
                  filter={`url(#glow-${k})`}
                />
              ) : null}
              {r.segs.map((s, i) => (
                <path
                  key={`${r.key}${String(i)}`}
                  d={d(s.pts)}
                  fill="none"
                  stroke={r.color}
                  strokeWidth={s.inside ? 0.22 : r.hero ? 0.5 : 0.3}
                  strokeDasharray={s.inside ? "0.5 0.5" : r.hero ? undefined : "0.9 0.6"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {r.g.map((g, i) => {
                const [x, y] = along(all, r.arrival === 0 ? 0 : g.at / r.arrival)
                return r.hero ? (
                  <circle
                    key={`${r.key}g${String(i)}`}
                    cx={x}
                    cy={y}
                    r="0.55"
                    fill="var(--pb-board)"
                    stroke={r.color}
                    strokeWidth="0.24"
                  />
                ) : (
                  <circle key={`${r.key}g${String(i)}`} cx={x} cy={y} r="0.32" fill={r.color} />
                )
              })}
              <g>
                {r.hero ? (
                  <circle r="1.6" fill={r.color} opacity="0.5" filter={`url(#glow-${k})`} />
                ) : null}
                <circle r={r.hero ? 0.75 : 0.55} fill={r.color} />
                <animateMotion
                  dur={`${String(Number((r.arrival * pace).toFixed(2)))}s`}
                  repeatCount="indefinite"
                  path={d(all)}
                  keyTimes="0;1"
                  keyPoints="0;1"
                  calcMode="linear"
                />
              </g>
            </g>
          )
        })}

        {/* Title block, in silkscreen. */}
        <g fontFamily={MONO} fill="var(--pb-silk)">
          <text x={tx} y="9" fontSize="1.3" letterSpacing="0.3" fill="var(--pb-silk-dim)">
            IBEX · RV32IMC · ALU TRACK
          </text>
          <text
            x={tx - 0.4}
            y="21"
            fontFamily={SANS}
            fontSize="10.5"
            fontWeight="600"
            letterSpacing="-0.4"
          >
            {improvement === null ? "—" : formatNumber(improvement, 2)}
            <tspan fill="var(--pb-hot)">×</tspan>
          </text>
          <text x={tx} y="25" fontSize="1.35" fill="var(--pb-silk-dim)">
            area × delay vs lowRISC Ibex,
          </text>
          <text x={tx} y="27" fontSize="1.35" fill="var(--pb-silk-dim)">
            behaviour proven unchanged
          </text>
          {stats.map((s, i) => {
            const y = 33 + i * 6.2
            const digits = s.unit === "" ? 0 : 2
            return (
              <g key={s.k}>
                <line
                  x1={tx}
                  x2="115"
                  y1={y - 2.2}
                  y2={y - 2.2}
                  stroke="var(--pb-silk)"
                  strokeWidth="0.08"
                  opacity="0.5"
                />
                <text x={tx} y={y} fontSize="1.1" letterSpacing="0.2" fill="var(--pb-silk-dim)">
                  {s.k}
                </text>
                <text x={tx} y={y + 2.7} fontSize="2.2" fill="var(--pb-ref)">
                  {s.a === null ? "—" : formatNumber(s.a, digits)}
                </text>
                <text x={tx + 8.6} y={y + 2.6} fontSize="1.6" fill="var(--pb-silk-dim)">
                  →
                </text>
                <text
                  x={tx + 12.2}
                  y={y + 2.7}
                  fontSize="2.2"
                  fontWeight="600"
                  fill="var(--pb-hot)"
                >
                  {s.b === null ? "—" : formatNumber(s.b, digits)}
                  <tspan fontSize="1.2" fontWeight="400" fill="var(--pb-silk-dim)" dx="0.4">
                    {s.unit}
                  </tspan>
                </text>
              </g>
            )
          })}
          <g fontSize="1.15">
            <line
              x1={tx}
              x2={tx + 3.5}
              y1="54"
              y2="54"
              stroke="var(--pb-ref)"
              strokeWidth="0.3"
              strokeDasharray="0.9 0.6"
            />
            <text x={tx + 4.5} y="54.4" fill="var(--pb-silk-dim)">
              lowRISC Ibex
            </text>
            <line
              x1={tx}
              x2={tx + 3.5}
              y1="56.6"
              y2="56.6"
              stroke="var(--pb-hot)"
              strokeWidth="0.5"
            />
            <text x={tx + 4.5} y="57" fill="var(--pb-silk-dim)">
              {paths.candidateId}
            </text>
            <circle
              cx={tx + 1.75}
              cy="59.2"
              r="0.55"
              fill="var(--pb-board)"
              stroke="var(--pb-hot)"
              strokeWidth="0.24"
            />
            <text x={tx + 4.5} y="59.6" fill="var(--pb-silk-dim)">
              one logic gate
            </text>
          </g>
          <g>
            <rect
              x={tx}
              y="64"
              width="26"
              height="10"
              fill="none"
              stroke="var(--pb-silk)"
              strokeWidth="0.12"
            />
            <line x1={tx} x2={tx + 26} y1="67" y2="67" stroke="var(--pb-silk)" strokeWidth="0.1" />
            <text x={tx + 1} y="66" fontSize="1.15" letterSpacing="0.15">
              REV {paths.candidateId.toUpperCase()}
            </text>
            <text x={tx + 1} y="69.2" fontSize="0.95" fill="var(--pb-silk-dim)">
              Nangate45 · OpenSTA · pre-route
            </text>
            <text x={tx + 1} y="71" fontSize="0.95" fill="var(--pb-silk-dim)">
              {paths.runId}
            </text>
            <text x={tx + 1} y="72.8" fontSize="0.95" fill="var(--pb-silk-dim)">
              autoresearch.fun · made with tscircuit
            </text>
          </g>
        </g>

        {/* The timing ruler. */}
        <g fontFamily={MONO}>
          <text x={rx0} y="67" fontSize="1.1" letterSpacing="0.2" fill="var(--pb-silk-dim)">
            WORST PATH, ns · dotted: fixed output budget
          </text>
          {Array.from({ length: clock * 2 + 1 }, (_, i) => i / 2).map((ns) => (
            <g key={`t${String(ns)}`}>
              <line
                x1={rt(ns)}
                x2={rt(ns)}
                y1="68.4"
                y2={ns % 1 === 0 ? 75.4 : 74.8}
                stroke={ns === clock ? "var(--pb-silk)" : "var(--pb-silk-dim)"}
                strokeWidth={ns === clock ? 0.18 : 0.06}
                opacity={ns === clock ? 1 : 0.6}
              />
              {ns % 1 === 0 ? (
                <text
                  x={rt(ns)}
                  y="77.1"
                  textAnchor={ns === clock ? "end" : "middle"}
                  fontSize="1"
                  fill="var(--pb-silk-dim)"
                >
                  {ns === clock ? "4 ns clock" : String(ns)}
                </text>
              ) : null}
            </g>
          ))}
          {rows.map(({ r, y }) => {
            const end = rt(r.arrival + external)
            return (
              <g key={r.key} opacity={r.show ? 1 : 0.3}>
                <text x={rx0 - 1} y={y + 0.35} textAnchor="end" fontSize="1" fill={r.color}>
                  {r.hero ? "NEW" : "REF"}
                </text>
                <line
                  x1={rt(0)}
                  x2={rt(r.arrival)}
                  y1={y}
                  y2={y}
                  stroke={r.color}
                  strokeWidth={r.hero ? 0.4 : 0.25}
                  strokeLinecap="round"
                />
                <line
                  x1={rt(r.arrival)}
                  x2={end}
                  y1={y}
                  y2={y}
                  stroke={r.color}
                  strokeWidth="0.22"
                  strokeDasharray="0.12 0.5"
                  strokeLinecap="round"
                />
                <line
                  x1={end}
                  x2={end}
                  y1={y - 0.8}
                  y2={y + 0.8}
                  stroke={r.color}
                  strokeWidth="0.2"
                />
                {r.g.map((g, i) =>
                  r.hero ? (
                    <circle
                      key={`rg${String(i)}`}
                      cx={rt(g.at)}
                      cy={y}
                      r="0.45"
                      fill="var(--pb-board)"
                      stroke={r.color}
                      strokeWidth="0.2"
                    />
                  ) : (
                    <circle key={`rg${String(i)}`} cx={rt(g.at)} cy={y} r="0.3" fill={r.color} />
                  ),
                )}
                <text
                  x={end}
                  textAnchor="end"
                  y={y - 0.9}
                  fontSize="1.15"
                  fontWeight="600"
                  fill={r.color}
                  stroke="var(--pb-board)"
                  strokeWidth="0.5"
                  paintOrder="stroke"
                >
                  {formatNumber(r.arrival + external, 2)} ns · {String(r.g.length)} gates
                </text>
              </g>
            )
          })}
        </g>
      </svg>
      <p className="text-xs text-fg-faint">
        An illustration: the core is one die, drawn here as a board with one part per block. The
        critical path is data: it starts where the timing report&apos;s start point lives (
        <span className="font-mono">{ref.from ?? "—"}</span> in the reference,{" "}
        <span className="font-mono">{cand.from ?? "—"}</span> in {paths.candidateId}), ends at{" "}
        <span className="font-mono">{cand.to ?? ref.to ?? "the fetch address"}</span>, and each bead
        sits at its gate&apos;s arrival time. Run {paths.runId}, one synthesis flow for both.
      </p>
    </div>
  )
}
