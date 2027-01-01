"use client"
import { useEffect, useRef } from "react"
import { loadOptics } from "@/lib/optics"

export function Wordmark({ name }: { name: string }) {
  const surfaceRef = useRef<HTMLCanvasElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const canvas = surfaceRef.current
    const slider = inputRef.current
    if (!canvas || !slider) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    let cancelled = false
    let frame = 0
    let observer: ResizeObserver | undefined
    function schedule() {
      if (frame === 0) frame = requestAnimationFrame(paint)
    }
    let draw: (() => void) | undefined
    function paint() {
      frame = 0
      draw?.()
    }
    void loadOptics().then((api) => {
      if (cancelled || !api) return
      draw = () => {
        const w = canvas.clientWidth,
          h = canvas.clientHeight
        if (w === 0 || h === 0) return
        const scale = Math.min(2, window.devicePixelRatio)
        if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
          canvas.width = Math.round(w * scale)
          canvas.height = Math.round(h * scale)
        }
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
        ctx.clearRect(0, 0, w, h)
        const phase = slider.valueAsNumber / 100
        const steps = Math.max(96, Math.ceil(w / 6))
        const gradient = ctx.createLinearGradient(0, 0, w, 0)
        gradient.addColorStop(0, "#2755ec")
        gradient.addColorStop(0.38, "#64bcff")
        gradient.addColorStop(0.6, "#397aff")
        gradient.addColorStop(1, "#7ddcff")
        ctx.strokeStyle = gradient
        for (let row = 0; row <= 48; row++) {
          ctx.globalAlpha = 0.36 + (0.6 * row) / 48
          ctx.lineWidth = row % 12 === 0 ? 1.55 : 0.8
          ctx.beginPath()
          for (let i = 0; i <= steps; i++) {
            const x = i / steps
            ctx.lineTo(w * x, h * api.strand(x, row / 48, phase * 3.5, phase))
          }
          ctx.stroke()
        }
        slider.disabled = false
      }
      observer = new ResizeObserver(schedule)
      observer.observe(canvas)
      slider.addEventListener("input", schedule)
      schedule()
    })
    return () => {
      cancelled = true
      observer?.disconnect()
      slider.removeEventListener("input", schedule)
      cancelAnimationFrame(frame)
    }
  }, [])
  return (
    <div className="signal">
      <h1 aria-label={name}>
        autoresearch<span>.</span>
      </h1>
      <div className="spectrum">
        <canvas aria-hidden="true" ref={surfaceRef} />
        <input
          ref={inputRef}
          disabled
          type="range"
          min="0"
          max="100"
          step=".5"
          defaultValue="41"
          aria-label="Adjust wave phase"
        />
        <div aria-hidden="true">
          <span>01 / Phase</span>
          <span>← Drag →</span>
        </div>
      </div>
    </div>
  )
}
