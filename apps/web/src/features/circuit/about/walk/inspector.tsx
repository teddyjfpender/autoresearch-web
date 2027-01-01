"use client"

/**
 * The state inspector: what an exact simulator shows after each step of Fig 6, as a debugger's
 * variable watch. One row per branch of the superposition, with every register as a plain value,
 * the branch's amplitude and its probability. Cells this step changed flash green, new rows slide
 * in, negative amplitudes are drawn in red.
 */
import { cn } from "@autoresearch/ui/lib/cn"
import { useState } from "react"

import {
  ENTRIES,
  checkInvariants,
  SNAPSHOTS,
  SYS_BITS,
  TARGET,
  indexMarginal,
  type RegName,
  type Row,
} from "./sim"

type BoxKey = keyof typeof SNAPSHOTS

interface Column {
  reg: RegName
  label: string
  format: (value: number) => string
}

const bitsOf = (value: number, width: number) => value.toString(2).padStart(width, "0")

const COLUMNS: Record<BoxKey, Column[]> = {
  prepare: [
    { reg: "i", label: "index", format: String },
    { reg: "alt", label: "alt", format: String },
    { reg: "keep", label: "keep", format: String },
    { reg: "s", label: "σ", format: String },
    { reg: "f", label: "flag", format: String },
  ],
  select: [
    { reg: "c", label: "PE", format: String },
    { reg: "i", label: "index", format: String },
    { reg: "sys", label: "system (q₅…q₀)", format: (v) => bitsOf(v, SYS_BITS) },
    { reg: "s", label: "σ", format: String },
    { reg: "f", label: "flag", format: String },
  ],
  unprepare: [
    { reg: "i", label: "index", format: String },
    { reg: "alt", label: "alt", format: String },
    { reg: "keep", label: "keep", format: String },
    { reg: "s", label: "σ", format: String },
    { reg: "f", label: "flag", format: String },
  ],
}

const GROUP_OVER = 12

if (process.env.NODE_ENV !== "production") checkInvariants()

const order = (a: Row, b: Row) => {
  for (const reg of ["i", "s", "alt", "sys"] as const) {
    const d = a.regs[reg] - b.regs[reg]
    if (d !== 0) return d
  }
  return 0
}

/** The row in `previous` this row came from: same id, or its nearest ancestor. */
function parentOf(row: Row, previous: Map<string, Row>) {
  let id = row.id
  for (;;) {
    const found = previous.get(id)
    if (found) return { row: found, same: id === row.id }
    const cut = id.lastIndexOf(".")
    if (cut < 0) return null
    id = id.slice(0, cut)
  }
}

function SystemBits({ value, before }: { value: number; before: number | null }) {
  const now = bitsOf(value, SYS_BITS)
  const was = before === null ? now : bitsOf(before, SYS_BITS)
  return (
    <span>
      {Array.from({ length: SYS_BITS }, (_, k) => now.charAt(k)).map((ch, k) => (
        <span
          key={`bit${String(SYS_BITS - k)}`}
          className={ch === was.charAt(k) ? undefined : "walk-flash rounded-sm text-accent"}
        >
          {ch}
        </span>
      ))}
    </span>
  )
}

function Amplitude({ amp, max, flipped }: { amp: number; max: number; flipped: boolean }) {
  const share = Math.min(1, Math.abs(amp) / max) * 50
  return (
    <div className="flex items-center gap-2">
      <div className="relative h-2 w-20 shrink-0 rounded-full bg-surface">
        <span className="absolute top-0 bottom-0 left-1/2 w-px bg-line-strong" />
        <span
          className={cn(
            "absolute top-0 bottom-0 rounded-full",
            amp < 0 ? "bg-bad" : "bg-fg-muted",
            flipped && "walk-flash",
          )}
          style={
            amp < 0
              ? { right: "50%", width: `${String(share)}%` }
              : { left: "50%", width: `${String(share)}%` }
          }
        />
      </div>
      <span className={cn("tabular-nums", amp < 0 ? "text-bad" : undefined)}>
        {amp < 0 ? "−" : "+"}
        {Math.abs(amp).toFixed(3)}
      </span>
    </div>
  )
}

export function StateInspector({ box, step }: { box: BoxKey; step: number }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const snaps = SNAPSHOTS[box]
  const snap = snaps[step] ?? snaps[0]
  if (!snap) return null
  const previous = new Map((step > 0 ? (snaps[step - 1]?.rows ?? []) : []).map((r) => [r.id, r]))
  const rows = [...snap.rows].sort(order)
  const columns = COLUMNS[box]
  const max = Math.max(...rows.map((r) => Math.abs(r.amp)))
  const grouped = rows.length > GROUP_OVER
  const groups = new Map<number, Row[]>()
  for (const r of rows) groups.set(r.regs.i, [...(groups.get(r.regs.i) ?? []), r])
  const marginal = indexMarginal(snap.rows)

  const renderRow = (row: Row, nested: boolean) => {
    const parent = step > 0 ? parentOf(row, previous) : { row, same: true }
    const isNew = !(parent?.same ?? false)
    const before = parent?.row ?? null
    const flipped = before !== null && Math.sign(before.amp) !== Math.sign(row.amp)
    return (
      <tr key={row.id} className={cn("border-t border-line", isNew && step > 0 && "walk-row-new")}>
        {columns.map((col) => {
          const changed = before !== null && before.regs[col.reg] !== row.regs[col.reg]
          return (
            <td
              key={col.reg}
              className={cn(
                "px-2 py-1 tabular-nums",
                nested && col.reg === "i" && "pl-5 text-fg-faint",
              )}
            >
              {col.reg === "sys" ? (
                <SystemBits value={row.regs.sys} before={before?.regs.sys ?? null} />
              ) : (
                <span className={changed ? "walk-flash rounded-sm px-0.5 text-accent" : undefined}>
                  {col.format(row.regs[col.reg])}
                </span>
              )}
            </td>
          )
        })}
        <td className="px-2 py-1">
          <Amplitude amp={row.amp} max={max} flipped={flipped} />
        </td>
        <td className="px-2 py-1 text-right text-fg-muted tabular-nums">
          {(row.amp * row.amp * 100).toFixed(1)}%
        </td>
      </tr>
    )
  }

  return (
    <div className="space-y-3 border-t border-line px-4 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-label">State inspector</p>
        <p className="text-xs text-fg-faint">
          What an exact simulator shows. A real device never lets you look.
        </p>
      </div>
      <p
        key={`what-${box}-${String(step)}`}
        className="walk-flash rounded-md bg-surface px-3 py-2 font-mono text-[12px] leading-relaxed text-fg"
      >
        {snap.what}
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="max-h-[22rem] overflow-auto rounded-lg border border-line">
          <table className="w-full min-w-[30rem] font-mono text-[12px]">
            <thead className="sticky top-0 bg-bg text-left text-fg-faint">
              <tr>
                {columns.map((col) => (
                  <th key={col.reg} className="px-2 py-1.5 font-normal">
                    {col.label}
                  </th>
                ))}
                <th className="px-2 py-1.5 font-normal">amplitude</th>
                <th className="px-2 py-1.5 text-right font-normal">prob.</th>
              </tr>
            </thead>
            <tbody key={`${box}-${String(step)}`} className="text-fg-muted">
              {grouped
                ? [...groups.entries()].map(([index, members]) => {
                    const key = `${box}-${String(index)}`
                    const expanded = open[key] ?? false
                    const p = members.reduce((sum, r) => sum + r.amp * r.amp, 0)
                    const changed = members.some((r) => {
                      const parent = parentOf(r, previous)
                      return (
                        parent === null ||
                        !parent.same ||
                        columns.some((c) => parent.row.regs[c.reg] !== r.regs[c.reg]) ||
                        Math.sign(parent.row.amp) !== Math.sign(r.amp)
                      )
                    })
                    return [
                      <tr key={key} className="border-t border-line bg-surface/40">
                        <td className="px-2 py-1 text-fg tabular-nums">
                          <span
                            className={
                              changed && step > 0
                                ? "walk-flash rounded-sm px-0.5 text-accent"
                                : undefined
                            }
                          >
                            {String(index)}
                          </span>
                        </td>
                        <td colSpan={columns.length - 1} className="px-2 py-1">
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() => {
                              setOpen((o) => ({ ...o, [key]: !expanded }))
                            }}
                            className="text-fg-faint hover:text-fg"
                          >
                            {expanded ? "▾" : "▸"} ×{String(members.length)} branches
                          </button>
                        </td>
                        <td className="px-2 py-1 text-fg-faint">—</td>
                        <td className="px-2 py-1 text-right text-fg tabular-nums">
                          {(p * 100).toFixed(1)}%
                        </td>
                      </tr>,
                      ...(expanded ? members.map((r) => renderRow(r, true)) : []),
                    ]
                  })
                : rows.map((r) => renderRow(r, false))}
            </tbody>
          </table>
        </div>
        <div>
          <p className="font-mono text-[11px] text-fg-faint">P(index = l) · target outline</p>
          <div className="mt-2 flex h-28 items-end gap-2">
            {Array.from({ length: ENTRIES }, (_, l) => {
              const p = marginal[l] ?? 0
              const target = TARGET[l] ?? 0
              return (
                <div key={l} className="flex flex-1 flex-col items-center gap-1">
                  <div className="relative h-24 w-full">
                    <span
                      className="absolute bottom-0 left-0 w-full rounded-t-sm border border-dashed border-fg-faint"
                      style={{ height: `${String(target * 100 * 1.8)}%` }}
                    />
                    <span
                      className="absolute bottom-0 left-1/4 w-1/2 rounded-t-sm bg-accent/80 transition-[height] duration-500"
                      style={{ height: `${String(Math.min(100, p * 100 * 1.8))}%` }}
                    />
                  </div>
                  <span className="font-mono text-[10px] text-fg-faint">{String(l)}</span>
                </div>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-fg-faint">
            Dashed: wₗ/λ from the table. Green: the simulated state now.
          </p>
        </div>
      </div>
    </div>
  )
}
