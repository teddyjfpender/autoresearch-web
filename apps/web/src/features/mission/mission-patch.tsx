import { cn } from "@autoresearch/ui/lib/cn"
import { useId } from "react"

/** A small, stable hash so every mission draws the same patch on every render. */
function seed(text: string): () => number {
  let h = 2166136261
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}

/**
 * A mission patch, after the embroidered crests of crewed flights: the mission's name and call
 * sign around a double ring, and inside it concentric orbits around a body, with one craft in
 * launch orange. The layout is derived from the mission's slug, so each patch is its own.
 */
export function MissionPatch({
  slug,
  name,
  label,
  className,
}: {
  slug: string
  name: string
  /** Text for the lower arc, e.g. the mission's area. */
  label: string
  className?: string
}) {
  const id = useId().replace(/:/g, "")
  const random = seed(slug)
  const tilt = Math.round(random() * 140 - 70)
  const orbits = [0.62, 0.8, 1].map((scale, i) => ({
    rx: 31 * scale,
    ry: 31 * scale * (0.32 + random() * 0.18),
    rotate: tilt + i * Math.round(random() * 24 - 12),
  }))
  const craft = orbits[1 + Math.floor(random() * 2)] ?? { rx: 25, ry: 10, rotate: tilt }
  const angle = random() * Math.PI * 2
  const stars = Array.from({ length: 7 }, () => ({
    x: 50 + (random() - 0.5) * 52,
    y: 50 + (random() - 0.5) * 52,
    r: 0.35 + random() * 0.45,
  })).filter((star) => Math.hypot(star.x - 50, star.y - 50) < 27)
  const body = 6 + random() * 4
  // Fit the name to the upper arc (about 110 units long) at up to 7 units per glyph.
  const nameSize = Math.min(7, 110 / (name.length * 0.82))

  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${name} patch`}
      className={cn("shrink-0 text-fg", className)}
    >
      <defs>
        <path id={`${id}-top`} d="M 13 50 A 37 37 0 0 1 87 50" />
        <path id={`${id}-bottom`} d="M 10 50 A 40 40 0 0 0 90 50" />
        <clipPath id={`${id}-field`}>
          <circle cx="50" cy="50" r="30" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="48" fill="var(--ar-bg-raised)" />
      <circle cx="50" cy="50" r="48" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="50" cy="50" r="45.4" fill="none" stroke="currentColor" strokeWidth="0.4" />
      <circle cx="50" cy="50" r="31" fill="var(--ar-surface)" />
      <g clipPath={`url(#${id}-field)`}>
        {stars.map((star) => (
          <circle
            key={`${String(star.x)}-${String(star.y)}`}
            cx={star.x}
            cy={star.y}
            r={star.r}
            fill="currentColor"
            opacity="0.5"
          />
        ))}
        {orbits.map((orbit, i) => (
          <ellipse
            key={orbit.rx}
            cx="50"
            cy="50"
            rx={orbit.rx}
            ry={orbit.ry}
            transform={`rotate(${String(orbit.rotate)} 50 50)`}
            fill="none"
            stroke="var(--ar-fg-faint)"
            strokeWidth={i === 0 ? 0.7 : 0.45}
            strokeDasharray={i === 2 ? "1.2 1.6" : undefined}
          />
        ))}
        <circle
          cx="50"
          cy="50"
          r={body}
          fill="var(--ar-accent-soft)"
          stroke="currentColor"
          strokeWidth="0.6"
        />
        <g transform={`rotate(${String(craft.rotate)} 50 50)`}>
          <circle
            cx={50 + craft.rx * Math.cos(angle)}
            cy={50 + craft.ry * Math.sin(angle)}
            r="1.9"
            fill="var(--ar-accent)"
          />
        </g>
      </g>
      <circle cx="50" cy="50" r="31" fill="none" stroke="currentColor" strokeWidth="0.8" />
      <text
        fontSize={nameSize}
        letterSpacing={nameSize * 0.2}
        fill="currentColor"
        style={{ fontFamily: "var(--ar-font-mono)" }}
      >
        <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">
          {name.toUpperCase()}
        </textPath>
      </text>
      <text
        fontSize={Math.min(6, 110 / (label.length * 0.8))}
        letterSpacing="1.2"
        fill="var(--ar-accent)"
        style={{ fontFamily: "var(--ar-font-mono)" }}
      >
        <textPath
          href={`#${id}-bottom`}
          startOffset="50%"
          textAnchor="middle"
          dominantBaseline="hanging"
        >
          {label}
        </textPath>
      </text>
      <circle cx="11.5" cy="50" r="1" fill="currentColor" />
      <circle cx="88.5" cy="50" r="1" fill="currentColor" />
    </svg>
  )
}
