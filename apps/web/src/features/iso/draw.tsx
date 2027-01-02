/* eslint-disable @eslint-react/no-array-index-key -- fixed, never-reordered part lists */
/**
 * Server-safe drawing components, adapted from the Anatomy skill kit (kit/react/draw.tsx,
 * MIT License, Copyright (c) 2026 Ryan) for this app's strict TypeScript settings.
 */
import type { Flat, LineTone, SolidPaths, Tone } from "./iso-kit"

const tenth = (value: number) => Math.round(value * 10) / 10

export function Solid({
  paths,
  tone = "hi",
  crease = "faint",
  halo = false,
  lit = false,
  inner,
}: {
  paths: SolidPaths
  tone?: Tone
  crease?: Tone | "none"
  halo?: boolean
  lit?: boolean
  inner?: string
}) {
  return (
    <g className="iso-solid" data-lit={lit ? "" : undefined}>
      {halo ? <path className="iso-halo" d={paths.fill} /> : null}
      <path className="iso-fill" d={paths.fill} />
      {paths.shades.map((d, shade) =>
        d === "" ? null : <path key={shade} className="iso-shade" data-shade={shade} d={d} />,
      )}
      <path className="iso-top" d={paths.top} />
      {crease === "none" || paths.crease === "" ? null : (
        <path className="iso-line" data-tone={crease} d={paths.crease} />
      )}
      {crease === "none" || paths.bevel === undefined || paths.bevel === "" ? null : (
        <path className="iso-line" data-tone={crease} d={paths.bevel} />
      )}
      {inner === undefined ? null : <path className="iso-line" data-tone="faint" d={inner} />}
      <path className="iso-line" data-tone={tone} d={paths.outline} />
    </g>
  )
}

/** An empty solid whose paths the live component writes with `paintSolid`. */
export function SolidSlot({ tone = "mid", lit = false }: { tone?: Tone; lit?: boolean }) {
  return (
    <g className="iso-solid" data-lit={lit ? "" : undefined}>
      <path className="iso-fill" data-k="fill" />
      <path className="iso-shade" data-shade={0} data-k="s0" />
      <path className="iso-shade" data-shade={1} data-k="s1" />
      <path className="iso-shade" data-shade={2} data-k="s2" />
      <path className="iso-shade" data-shade={3} data-k="s3" />
      <path className="iso-top" data-k="top" />
      <path className="iso-line" data-tone="faint" data-k="crease" />
      <path className="iso-line" data-tone={tone} data-k="outline" />
    </g>
  )
}

export function paintSolid(group: Element | null, paths: SolidPaths | null) {
  if (!group) return
  const write = (key: string, d: string) => {
    const node = group.querySelector(`[data-k="${key}"]`)
    if (node && node.getAttribute("d") !== d) node.setAttribute("d", d)
  }
  write("fill", paths?.fill ?? "")
  for (let shade = 0; shade < 4; shade++) write(`s${String(shade)}`, paths?.shades[shade] ?? "")
  write("top", paths?.top ?? "")
  write("crease", paths?.crease ?? "")
  write("outline", paths?.outline ?? "")
}

export function Line({
  d,
  tone = "lo",
  free = false,
}: {
  d: string
  tone?: LineTone
  free?: boolean
}) {
  if (d === "") return null
  return <path className="iso-line" data-tone={tone} data-free={free ? "" : undefined} d={d} />
}

export function Dots({
  points,
  size = 0.5,
  tone = "mid",
}: {
  points: readonly Flat[]
  size?: number
  tone?: Tone
}) {
  return (
    <g className="iso-dots" data-tone={tone}>
      {points.map(([x, y], index) => (
        <circle key={index} cx={tenth(x)} cy={tenth(y)} r={size} />
      ))}
    </g>
  )
}
