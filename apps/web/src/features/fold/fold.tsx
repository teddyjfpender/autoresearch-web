import { cn } from "@autoresearch/ui/lib/cn"
import type { ReactNode } from "react"

/**
 * A heading that opens in place. Folds that share a name open one at a time. The movement is in
 * globals.css, and a mark that turns with it takes the class fold-mark. Wrap a group in <Folds>.
 */
export function Fold({
  name,
  open,
  className,
  summary,
  summaryClassName,
  children,
}: {
  name?: string
  open?: boolean
  className?: string
  summary: ReactNode
  summaryClassName?: string
  children: ReactNode
}) {
  return (
    <details name={name} open={open} className={cn("fold", className)}>
      <summary className={summaryClassName}>{summary}</summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}
