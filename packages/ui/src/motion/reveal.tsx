import type { CSSProperties, ReactNode } from "react"

import { cn } from "../lib/cn"

export interface RevealProps {
  children: ReactNode
  delay?: number
  /** How far below its place the block starts, in pixels. */
  y?: number
  className?: string
}

/**
 * Rises into place as the page opens. The block is there to be read from the first paint, with or
 * without scripts, and only its position moves.
 */
export function Reveal({ children, delay = 0, y = 14, className }: RevealProps) {
  const style = { "--rise": `${String(y)}px`, animationDelay: `${String(delay)}s` } as CSSProperties
  return (
    // The browser would take the rise for a change in the layout, and scroll to make up for it.
    <div className={cn("animate-rise [overflow-anchor:none]", className)} style={style}>
      {children}
    </div>
  )
}
