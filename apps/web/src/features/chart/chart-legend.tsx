/** A chart key drawn with the chart's own marks, so colours never have to be named in words. */
export function ChartLegend({
  items,
}: {
  items: readonly {
    mark: "line" | "dash" | "dot" | "ring" | "point"
    color: string
    label: string
  }[]
}) {
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-fg-muted">
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-2">
          <svg aria-hidden viewBox="0 0 20 10" className="h-2.5 w-5 shrink-0">
            {item.mark === "line" ? (
              <line x1="0" y1="5" x2="20" y2="5" stroke={item.color} strokeWidth="2" />
            ) : item.mark === "dash" ? (
              <line x1="0" y1="5" x2="20" y2="5" stroke={item.color} strokeWidth="1.5" />
            ) : item.mark === "ring" ? (
              <circle cx="10" cy="5" r="3.5" fill="none" stroke={item.color} strokeWidth="1.5" />
            ) : item.mark === "point" ? (
              <circle cx="10" cy="5" r="4" fill={item.color} />
            ) : (
              <circle cx="10" cy="5" r="2" fill={item.color} />
            )}
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  )
}
