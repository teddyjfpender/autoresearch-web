"use client"

import { useEffect, useRef, type ReactNode } from "react"

const box = (element: Element) => element.getBoundingClientRect()
/** Where an element is on the page, whatever the scroll position. */
const place = (element: Element) => box(element).top + window.scrollY

/** The stylesheet's movement, or undefined when a fold opens at once. */
function movement(fold: Element) {
  const style = getComputedStyle(fold, "::details-content")
  const duration = Number.parseFloat(style.transitionDuration) * 1000
  return duration > 0 ? { duration, easing: style.getPropertyValue("--fold-ease") } : undefined
}

/** The height a fold is moving to. */
function settled(fold: HTMLDetailsElement) {
  const [summary, body] = fold.children
  if (!summary || !body) return box(fold).height
  return box(summary).bottom - box(fold).top + (fold.open ? box(body).height : 0)
}

/**
 * A group of folds that open one at a time. The stylesheet moves each fold, and this adds what it
 * cannot know. A row goes straight from its old height to its new one when two folds in it swap,
 * and the heading that was clicked stays under the pointer when a fold above it closes.
 */
export function Folds({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current
    if (root === null) return
    let frame = 0
    let above: HTMLDetailsElement | undefined
    const unpad = () => above?.style.removeProperty("min-height")
    const release = () => {
      cancelAnimationFrame(frame)
      unpad()
    }
    const follow = (event: MouseEvent) => {
      const summary = event.target instanceof Element ? event.target.closest("summary") : null
      const clicked = summary?.parentElement
      if (!summary || !(clicked instanceof HTMLDetailsElement)) return
      cancelAnimationFrame(frame)
      const top = box(summary).top
      const folds = [...root.querySelectorAll("details")]
      const rowOf = (fold: Element) =>
        folds.filter((item) => Math.abs(box(item).top - box(fold).top) < 1)
      const row = rowOf(clicked)
      const closing = folds.find((fold) => fold.open && !row.includes(fold))
      const rows = [clicked, ...(closing ? [closing] : [])].map((fold) => {
        const members = rowOf(fold)
        return { fold, members, from: Math.max(...members.map((item) => box(item).height)) }
      })
      // By the next frame the browser has opened the fold and closed the other one.
      frame = requestAnimationFrame(() => {
        unpad()
        const timing = movement(clicked)
        const held = rows.map(({ fold, members, from }) => {
          for (const item of members) for (const old of item.getAnimations()) old.cancel()
          const minHeight = [from, settled(fold)].map((height) => `${String(height)}px`)
          return timing && fold.animate({ minHeight }, timing)
        })
        const moving = folds.filter(
          (fold) => box(fold).top < box(clicked).top - 1 && fold.getAnimations().length > 0,
        )
        above = moving.at(-1)
        const end = moving.reduce(
          (sum, fold) => sum - box(fold).height + Math.max(...rowOf(fold).map(settled)),
          place(summary),
        )
        // The page scrolls in whole pixels, so the row above is padded to keep the heading a whole
        // number of pixels from its resting place. Otherwise it trembles by the part left over.
        const hold = () => {
          unpad()
          const running = held[0]?.playState === "running"
          const left = place(summary) - end
          const rest = Math.ceil(left) - left
          if (running && above && rest > 0) {
            const height = `${String(box(above).height + rest)}px`
            above.style.setProperty("min-height", height, "important")
          }
          const slid = Math.round(box(summary).top - top)
          if (slid !== 0) window.scrollBy({ top: slid, behavior: "instant" })
          if (running) frame = requestAnimationFrame(hold)
        }
        hold()
      })
    }
    root.addEventListener("click", follow)
    window.addEventListener("wheel", release, { passive: true })
    window.addEventListener("touchmove", release, { passive: true })
    return () => {
      release()
      root.removeEventListener("click", follow)
      window.removeEventListener("wheel", release)
      window.removeEventListener("touchmove", release)
    }
  }, [])
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}
