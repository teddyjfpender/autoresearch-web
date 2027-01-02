"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

import type { Axis } from "./plot"

/**
 * Width of an element, tracked as it resizes. A callback ref, so the observer follows the element
 * when a chart swaps what it renders (an empty state, a track switch): it re-attaches to the new
 * node, and a detached node's zero width is ignored rather than shrinking the chart.
 */
export function useWidth(initial = 960) {
  const [width, setWidth] = useState(initial)
  const observerRef = useRef<ResizeObserver | null>(null)
  const ref = useCallback((node: HTMLDivElement | null) => {
    observerRef.current?.disconnect()
    observerRef.current = null
    if (node === null) return
    const measure = (value: number) => {
      if (value > 0) setWidth(Math.max(300, Math.round(value)))
    }
    measure(node.getBoundingClientRect().width)
    const next = new ResizeObserver(([entry]) => {
      if (entry !== undefined) measure(entry.contentRect.width)
    })
    next.observe(node)
    observerRef.current = next
  }, [])
  useEffect(
    () => () => {
      observerRef.current?.disconnect()
    },
    [],
  )
  return [ref, width] as const
}

export interface Margin {
  top: number
  right: number
  bottom: number
  left: number
}

/**
 * The frame every dot chart shares: horizontal gridlines on the y ticks, a baseline and left axis,
 * tick labels outside the plot, and the axis titles. Ticks come from `makeAxis`, so they are round
 * values on a rounded domain; the frame never invents its own.
 */
export function PlotFrame({
  width,
  height,
  margin,
  x,
  y,
  xTitle,
  yTitle,
  xGrid = false,
  children,
}: {
  width: number
  height: number
  margin: Margin
  x: Axis
  y: Axis
  xTitle?: string
  yTitle?: string
  /** Also draw vertical gridlines on the x ticks. */
  xGrid?: boolean
  children?: ReactNode
}) {
  const left = margin.left
  const right = width - margin.right
  const top = margin.top
  const bottom = height - margin.bottom
  return (
    <g>
      {y.minor.map((tick) => (
        <line
          key={`ym${String(tick)}`}
          x1={left}
          x2={right}
          y1={y.map(tick)}
          y2={y.map(tick)}
          stroke="var(--ar-line)"
          strokeOpacity="0.45"
        />
      ))}
      {y.ticks.map((tick) => (
        <g key={`y${String(tick)}`}>
          <line x1={left} x2={right} y1={y.map(tick)} y2={y.map(tick)} stroke="var(--ar-line)" />
          <text
            x={left - 10}
            y={y.map(tick)}
            dy="0.32em"
            textAnchor="end"
            className="fill-fg-faint font-mono text-[11px] tabular"
          >
            {y.format(tick)}
          </text>
        </g>
      ))}
      {xGrid
        ? x.ticks.map((tick) => (
            <line
              key={`xg${String(tick)}`}
              x1={x.map(tick)}
              x2={x.map(tick)}
              y1={top}
              y2={bottom}
              stroke="var(--ar-line)"
            />
          ))
        : null}
      {x.minor.map((tick) => (
        <line
          key={`xm${String(tick)}`}
          x1={x.map(tick)}
          x2={x.map(tick)}
          y1={bottom}
          y2={bottom + 3}
          stroke="var(--ar-line-strong)"
        />
      ))}
      {x.ticks.map((tick) => (
        <g key={`x${String(tick)}`}>
          <line
            x1={x.map(tick)}
            x2={x.map(tick)}
            y1={bottom}
            y2={bottom + 5}
            stroke="var(--ar-line-strong)"
          />
          <text
            x={x.map(tick)}
            y={bottom + 19}
            textAnchor="middle"
            className="fill-fg-faint font-mono text-[11px] tabular"
          >
            {x.format(tick)}
          </text>
        </g>
      ))}
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--ar-line-strong)" />
      <line x1={left} x2={left} y1={top} y2={bottom} stroke="var(--ar-line-strong)" />
      {yTitle === undefined ? null : (
        <text
          transform={`translate(14 ${String((top + bottom) / 2)}) rotate(-90)`}
          textAnchor="middle"
          className="fill-fg-faint text-[11px]"
        >
          {yTitle}
        </text>
      )}
      {xTitle === undefined ? null : (
        <text
          x={(left + right) / 2}
          y={height - 6}
          textAnchor="middle"
          className="fill-fg-faint text-[11px]"
        >
          {xTitle}
        </text>
      )}
      {children}
    </g>
  )
}
