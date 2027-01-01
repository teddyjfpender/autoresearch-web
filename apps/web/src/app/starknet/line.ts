import type { CSSProperties } from "react"

/** Hands a route's colour to the stylesheet, which uses it for rails and marks but never for text. */
export const lineStyle = (color: string | undefined): CSSProperties =>
  ({ "--line": color }) as CSSProperties
