"use client"

import { useEffect, useRef, type ReactNode } from "react"

/**
 * Opening a stop closes the one that was open. When that one is further up, the page would slide
 * under the reader, so this keeps the stop they chose where it was until both have settled.
 */
export function HoldScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current
    if (root === null) return
    let frame = 0
    const release = () => {
      cancelAnimationFrame(frame)
    }
    const hold = (event: MouseEvent) => {
      const summary = event.target instanceof Element ? event.target.closest("summary") : null
      if (summary === null) return
      release()
      const top = summary.getBoundingClientRect().top
      const until = performance.now() + 600
      const step = () => {
        const moved = summary.getBoundingClientRect().top - top
        if (Math.abs(moved) >= 1) window.scrollBy({ top: moved, behavior: "instant" })
        if (performance.now() < until) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }
    root.addEventListener("click", hold)
    window.addEventListener("wheel", release, { passive: true })
    window.addEventListener("touchmove", release, { passive: true })
    return () => {
      release()
      root.removeEventListener("click", hold)
      window.removeEventListener("wheel", release)
      window.removeEventListener("touchmove", release)
    }
  }, [])
  return <div ref={ref}>{children}</div>
}
