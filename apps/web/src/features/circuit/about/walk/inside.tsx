"use client"
/* eslint-disable @eslint-react/no-array-index-key -- fixed, never-reordered part lists */

/**
 * Inside the boxes: the sub-circuits of PREPARE, SELECT and PREPARE†, drawn with the Anatomy kit
 * on the same near-front circuit bench as the walk-step figure, stepped one gate at a time.
 */
import { cn } from "@autoresearch/ui/lib/cn"
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react"

import { Dots, Line, Solid } from "./draw"
import { StateInspector } from "./inspector"
import { BOXES, partTotal, totalOf, valuesAt, type Box, type Op } from "./inside-model"
import {
  boxCorners,
  cylinder,
  fitProjection,
  haloOf,
  insetPlan,
  iso,
  lineOnTop,
  planOutline,
  ring,
  sideSeam,
  slabOf,
  type Flat,
  type Plan,
  type Point3,
} from "./iso-kit"

const WIDTH = 640
const HEIGHT = 225
const PITCH = 4.6
const WIRE_X0 = 40
const WIRE_X1 = 250
const PUCK_X = 47
const COL_X0 = 60
const RAIL_H = 1
const TOP = RAIL_H + 0.05
const STILLNESS = "(prefers-reduced-motion: reduce)"
const STEP_SECONDS = 2.6

const BASE: Plan = { x: -12, y: -40, w: 268, d: 86, r: 6 }
const P = fitProjection([...boxCorners(BASE, -6, 0)], WIDTH, HEIGHT, {
  pad: 6,
  azimuth: 88,
  elevation: 56,
})
const at = (point: Point3): Flat => iso(point, P)
const fixed = (n: number) => n.toFixed(1)

function layout(box: Box) {
  const ys: Record<string, number> = {}
  let y = 0
  for (const [i, wire] of box.wires.entries()) {
    if (i > 0) y += PITCH + (wire.gap ?? 0)
    ys[wire.id] = y
  }
  const shift = -36 - 0
  for (const id of Object.keys(ys)) ys[id] = (ys[id] ?? 0) + shift
  const ops: { op: Op; step: number; x: number }[] = []
  const count = box.steps.reduce((n, s) => n + s.ops.length, 0)
  const pitch = Math.min(16, (WIRE_X1 - 8 - COL_X0) / Math.max(1, count - 1))
  let col = 0
  for (const [step, s] of box.steps.entries()) {
    for (const op of s.ops) ops.push({ op, step, x: COL_X0 + col++ * pitch })
  }
  return { ys, ops }
}

const yOf = (ys: Record<string, number>, id: string) => ys[id] ?? 0

function OpArt({ op, x, ys }: { op: Op; x: number; ys: Record<string, number> }) {
  const span = (ids: readonly string[]) => {
    const values = ids.map((id) => yOf(ys, id))
    return [Math.min(...values), Math.max(...values)] as const
  }
  const stem = (ids: readonly string[]) => {
    const [a, b] = span(ids)
    return <Line d={lineOnTop([x, a], [x, b], TOP, P)} tone="mid" />
  }
  const target = (id: string) => {
    const y = yOf(ys, id)
    return (
      <>
        <Line d={ring(x, y, 1.5, TOP, P, 18)} tone="hi" />
        <Line d={lineOnTop([x, y - 1.5], [x, y + 1.5], TOP, P)} tone="hi" />
        <Line d={lineOnTop([x - 1.5, y], [x + 1.5, y], TOP, P)} tone="hi" />
      </>
    )
  }
  const dot = (id: string, filled = true) =>
    filled ? (
      <Dots points={[at([x, yOf(ys, id), TOP])]} size={1.5} tone="hi" />
    ) : (
      <Line d={ring(x, yOf(ys, id), 0.9, TOP, P, 14)} tone="hi" />
    )
  const block = (ids: readonly string[], label: string, w = 5) => {
    const [a, b] = span(ids)
    const plan: Plan = { x: x - w, y: a - 2, w: w * 2, d: b - a + 4, r: 1 }
    const [lx, ly] = at([x, (a + b) / 2, 3.4])
    return (
      <>
        <path className="iso-halo" d={haloOf(plan, 0, 3.4, P)} />
        <Solid paths={slabOf(plan, 0, 3.4, P, 4, 0.4)} tone="mid" />
        <Line d={planOutline(insetPlan(plan, 0.9), 3.4, P)} tone="lo" />
        <text
          className="walk-op"
          x={fixed(lx)}
          y={fixed(ly)}
          textAnchor="middle"
          dominantBaseline="middle"
        >
          {label}
        </text>
      </>
    )
  }
  switch (op.kind) {
    case "box":
      return block(op.wires, op.label, op.label.length > 4 ? 7.5 : 4)
    case "measure":
      return (
        <>
          {op.wires.map((id) => {
            const y = yOf(ys, id)
            const plan: Plan = { x: x - 3, y: y - 1.8, w: 6, d: 3.6, r: 0.6 }
            const [lx, ly] = at([x, y, 2.6])
            return (
              <g key={id}>
                <Solid paths={slabOf(plan, 0, 2.6, P, 3, 0.3)} tone="mid" />
                <text
                  className="walk-op-small"
                  x={fixed(lx)}
                  y={fixed(ly)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  Mx
                </text>
              </g>
            )
          })}
        </>
      )
    case "toffoli":
      return (
        <>
          {stem([...op.controls.map(([id]) => id), op.target])}
          {op.controls.map(([id, b]) => (
            <g key={id}>{dot(id, b === 1)}</g>
          ))}
          {target(op.target)}
        </>
      )
    case "fanout":
      return (
        <>
          {op.targets.length > 0 ? stem([op.control, ...op.targets]) : null}
          {dot(op.control)}
          {op.targets.map((id) => (
            <g key={id}>{target(id)}</g>
          ))}
        </>
      )
    case "pauli":
      return (
        <>
          {stem([op.control, ...op.paulis.map(([id]) => id)])}
          {dot(op.control)}
          {op.paulis.map(([id, p]) => {
            const y = yOf(ys, id)
            const plan: Plan = { x: x - 1.9, y: y - 1.9, w: 3.8, d: 3.8, r: 0.5 }
            const [lx, ly] = at([x, y, 2.4])
            return (
              <g key={id}>
                <Solid paths={slabOf(plan, 0, 2.4, P, 3, 0.2)} tone="mid" />
                <text
                  className="walk-op-small"
                  x={fixed(lx)}
                  y={fixed(ly)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                >
                  {p}
                </text>
              </g>
            )
          })}
        </>
      )
    case "swap":
      return (
        <>
          {stem([op.control, ...op.pairs.flat()])}
          {dot(op.control)}
          {op.pairs.flat().map((id) => {
            const [lx, ly] = at([x, yOf(ys, id), TOP])
            return (
              <text
                key={id}
                className="walk-op"
                x={fixed(lx)}
                y={fixed(ly)}
                textAnchor="middle"
                dominantBaseline="middle"
              >
                ×
              </text>
            )
          })}
        </>
      )
  }
}

function BoxArt({ box, step }: { box: Box; step: number }) {
  const { ys, ops } = layout(box)
  const values = valuesAt(box, step)
  const hot = new Set(
    (box.steps[step]?.ops ?? []).flatMap((op) => {
      switch (op.kind) {
        case "box":
        case "measure":
          return op.wires
        case "toffoli":
          return [op.target]
        case "fanout":
          return op.targets
        case "pauli":
          return op.paulis.map(([id]) => id)
        case "swap":
          return op.pairs.flat()
      }
    }),
  )
  return (
    <>
      <path className="iso-halo" d={haloOf(BASE, -6, 6, P)} />
      <Solid paths={slabOf(BASE, -6, 6, P, 8, 1.2)} tone="mid" inner={sideSeam(BASE, -4, P, 8)} />
      <Line d={planOutline(insetPlan(BASE, 3.5), 0, P)} tone="faint" />
      {box.wires.map((wire) => {
        const y = yOf(ys, wire.id)
        const [lx, ly] = at([WIRE_X0 - 4, y, 0])
        return (
          <g key={wire.id}>
            <Solid
              paths={slabOf(
                { x: WIRE_X0, y: y - 0.5, w: WIRE_X1 - WIRE_X0, d: 1, r: 0.5 },
                0,
                RAIL_H,
                P,
                3,
              )}
              tone="mid"
              crease="none"
            />
            <text
              className="walk-label-small"
              x={fixed(lx)}
              y={fixed(ly)}
              textAnchor="end"
              dominantBaseline="middle"
            >
              {wire.label}
            </text>
          </g>
        )
      })}
      {ops.map(({ op, step: s, x }, i) => (
        <g
          key={i}
          className="walk-op-group"
          data-hot={s === step ? "" : undefined}
          data-future={s > step ? "" : undefined}
        >
          <OpArt op={op} x={x} ys={ys} />
        </g>
      ))}
      {box.wires.map((wire) => (
        <g
          key={wire.id}
          className="walk-puck"
          data-v={
            values[wire.id] === "1"
              ? "1"
              : values[wire.id] === "0"
                ? "0"
                : values[wire.id] === "m"
                  ? "m"
                  : "s"
          }
          data-hot={hot.has(wire.id) ? "" : undefined}
        >
          <Solid
            paths={cylinder(PUCK_X, yOf(ys, wire.id), 1.9, RAIL_H, 1.5, P, 24, 0.2)}
            tone="hi"
            crease="lo"
          />
        </g>
      ))}
    </>
  )
}

export function InsideBoxes() {
  const [boxIndex, setBoxIndex] = useState(0)
  const [step, setStep] = useState(0)
  const [touring, setTouring] = useState(true)
  const [visible, setVisible] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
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
  const box = BOXES[boxIndex] ?? BOXES[0]
  if (!box) throw new Error("no boxes")
  const lastStep = box.steps.length - 1
  const current = still && touring ? lastStep : step

  useEffect(() => {
    const node = rootRef.current
    if (!node) return
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible(Boolean(entries.at(-1)?.isIntersecting))
      },
      { rootMargin: "120px 0px" },
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!touring || still || !visible) return
    const timer = window.setInterval(() => {
      setStep((s) => {
        if (s < lastStep) return s + 1
        setBoxIndex((b) => (b + 1) % BOXES.length)
        return 0
      })
    }, STEP_SECONDS * 1000)
    return () => {
      window.clearInterval(timer)
    }
  }, [touring, still, visible, lastStep])

  const choose = (b: number) => {
    setBoxIndex(b)
    setStep(0)
    setTouring(false)
  }
  const stepTo = (s: number) => {
    setStep(Math.max(0, Math.min(lastStep, s)))
    setTouring(false)
  }
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") stepTo(current + 1)
    else if (event.key === "ArrowLeft") stepTo(current - 1)
    else if (event.key === "Home") stepTo(0)
    else if (event.key === "End") stepTo(lastStep)
    else if (event.key === " ") setTouring((t) => !t)
    else return
    event.preventDefault()
  }

  const stepData = box.steps[current]
  const spent = box.steps.slice(0, current + 1).reduce((sum, s) => sum + s.toffolis, 0)
  const total = totalOf(box)

  return (
    <figure className="walk-inside overflow-hidden rounded-2xl border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <span className="mr-2 font-mono text-[11px] text-fg-muted">Fig 6 · inside</span>
        {BOXES.map((item, b) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={b === boxIndex}
            onClick={() => {
              choose(b)
            }}
            className={cn(
              "rounded-full border px-3 py-1 font-mono text-[11px] transition-colors",
              b === boxIndex
                ? "border-line-strong bg-surface text-fg"
                : "border-line text-fg-muted hover:text-fg",
            )}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className="px-1 pt-4 pb-2 sm:px-4">
        <p
          className="min-h-[3.2em] px-3 text-base leading-snug text-fg sm:text-lg"
          aria-live="polite"
        >
          {stepData?.caption}
        </p>
        <div
          ref={rootRef}
          className="walk-fig mt-2"
          tabIndex={0}
          role="slider"
          aria-label={`Inside ${box.name}. Arrow keys step through its gates; Space plays or pauses.`}
          aria-valuemin={1}
          aria-valuemax={lastStep + 1}
          aria-valuenow={current + 1}
          aria-valuetext={`Step ${String(current + 1)} of ${String(lastStep + 1)}`}
          onKeyDown={onKey}
        >
          <svg
            viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
            role="img"
            aria-label={`The sub-circuit inside ${box.name}, drawn as wires on a bench with its gates in order; the gate acting now is green.`}
          >
            <BoxArt box={box} step={current} />
          </svg>
        </div>
      </div>
      <StateInspector box={box.key} step={current} />
      <div className="space-y-3 border-t border-line px-4 py-3">
        <div className="flex items-center gap-3 font-mono text-[11px] text-fg-muted">
          <span className="tabular-nums">
            Toffolis {String(spent)} / {String(total)}
          </span>
          <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-surface">
            {box.parts.map((part) => {
              const share = partTotal(box, part) / Math.max(1, total)
              return (
                <span
                  key={part}
                  title={part}
                  className={cn(
                    "h-full border-r border-bg transition-colors",
                    stepData?.part === part ? "bg-accent" : "bg-fg-faint/50",
                  )}
                  style={{ width: `${String(share * 100)}%` }}
                />
              )
            })}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-fg-faint">
          {box.parts.map((part) => (
            <span key={part} className={stepData?.part === part ? "text-fg" : undefined}>
              {part} {String(partTotal(box, part))}
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stepTo(current - 1)
            }}
            className="rounded-full border border-line px-3 py-1 font-mono text-[11px] text-fg-muted hover:text-fg"
          >
            ← Back
          </button>
          <button
            type="button"
            onClick={() => {
              stepTo(current + 1)
            }}
            className="rounded-full border border-line px-3 py-1 font-mono text-[11px] text-fg-muted hover:text-fg"
          >
            Next →
          </button>
          <span className="font-mono text-[11px] text-fg-faint tabular-nums">
            step {String(current + 1)} of {String(lastStep + 1)}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!touring && current === lastStep) setStep(0)
              setTouring((t) => !t)
            }}
            className="ml-auto rounded-full border border-line px-3 py-1 font-mono text-[11px] text-fg-muted hover:text-fg"
          >
            {touring && !still ? "Pause" : "Play"}
          </button>
        </div>
      </div>
    </figure>
  )
}
