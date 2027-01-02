import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"

/** The bar over every map: the one way out of it at the left, and its tools at the right. */
export function TopBar({
  back,
  title,
  children,
}: {
  back: { label: string; href: string }
  /** For a page with no heading of its own. */
  title?: string
  children: ReactNode
}) {
  return (
    <nav className="top-bar">
      <a href={back.href}>
        <ArrowLeft size={16} />
        {back.label}
      </a>
      {title === undefined ? null : <h1>{title}</h1>}
      <div>{children}</div>
    </nav>
  )
}
