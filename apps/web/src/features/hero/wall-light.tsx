"use client"

import { cn } from "@autoresearch/ui/lib/cn"
import { useEffect, useRef } from "react"

import { BLUE_HOUR, DAYLIGHT, paint, renderScene, type Palette } from "./light"

/** The longest edge the scene is computed at; it is resampled to the canvas when printed. */
const MAX_EDGE = 1100

type Rgb = [number, number, number]

/** Resolve a design token to sRGB by letting a canvas parse it (tokens are oklch). */
function readToken(name: string): Rgb {
  const probe = document.createElement("canvas")
  probe.width = 1
  probe.height = 1
  const context = probe.getContext("2d", { willReadFrequently: true })
  if (!context) return [0, 0, 0]
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  context.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

const mix = (from: Rgb, to: Rgb, k: number): Rgb => [
  from[0] + (to[0] - from[0]) * k,
  from[1] + (to[1] - from[1]) * k,
  from[2] + (to[2] - from[2]) * k,
]

const hex = (rgb: Rgb) =>
  `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`

/**
 * The duotone is mixed from the theme's own neutrals, so the image sits in the page instead of
 * on it. In the dark theme the wall is the page colour and the window glows; in the light theme
 * the wall is in gentle shade and the window is brighter than the page.
 */
function readPalette(light: boolean): Palette {
  const bg = readToken("--ar-bg")
  const faint = readToken("--ar-fg-faint")
  return light
    ? {
        shadow: hex(faint),
        mid: hex(mix(bg, faint, 0.2)),
        high: hex(mix(bg, [255, 255, 255], 0.7)),
        ground: hex(bg),
      }
    : {
        shadow: hex(bg),
        mid: hex(mix(bg, faint, 0.4)),
        high: hex(mix(bg, faint, 1.25)),
        ground: hex(bg),
      }
}

/**
 * Light on one wall, printed as a duotone of the theme's neutrals. Rendered once per size and
 * theme: the same window and leaf shadows in both, as a glow in the dark and as sunlight on a
 * shaded wall in the light.
 */
export function WallLight({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return

    let timer = 0
    let lastWidth = 0

    const render = () => {
      const rect = canvas.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      lastWidth = rect.width
      const k = Math.min(1, MAX_EDGE / Math.max(rect.width, rect.height))
      const w = Math.round(rect.width * k)
      const h = Math.round(rect.height * k)
      const light = document.documentElement.dataset["theme"] === "light"
      // The scene is computed small, then printed at device resolution so the dither stays fine.
      const dpr = Math.min(window.devicePixelRatio, 2)
      canvas.width = Math.round(rect.width * dpr)
      canvas.height = Math.round(rect.height * dpr)
      paint(canvas, renderScene(light ? DAYLIGHT : BLUE_HOUR, w, h), w, h, readPalette(light))
      canvas.dataset["ready"] = "true"
    }

    const schedule = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(render, 120)
    }

    render()
    const resizeObserver = new ResizeObserver(() => {
      if (Math.abs(canvas.getBoundingClientRect().width - lastWidth) >= 1) schedule()
    })
    resizeObserver.observe(canvas)
    const themeObserver = new MutationObserver(render)
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    })
    return () => {
      window.clearTimeout(timer)
      resizeObserver.disconnect()
      themeObserver.disconnect()
    }
  }, [])

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn(
        "size-full opacity-0 transition-opacity duration-1000 data-[ready=true]:opacity-100",
        className,
      )}
    />
  )
}
