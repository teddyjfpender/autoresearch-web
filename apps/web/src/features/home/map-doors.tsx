import { ArrowUpRight } from "lucide-react"

import { GAMES_MAP } from "@/features/live/games-map"
import { STARKNET_MAP } from "@/features/atlas/starknet-map"
import { widthOf, type MapSpec } from "@/features/console/map-spec"
import { mapHref } from "@/lib/domain-url"

const DOORS = [
  { site: "starknet", map: STARKNET_MAP, about: "From contracts to proofs" },
  { site: "gaming", map: GAMES_MAP, about: "One shared game world" },
] as const

/** One height for both, so the names under them line up. */
const HEIGHT = 450

/** A map's own lines and dots, too small for names, with its trains running. */
function MiniMap({ map }: { map: MapSpec }) {
  const { manifest, view, rails, positions, interchanges } = map
  return (
    <svg
      viewBox={`20 ${String(view.top + view.height / 2 - HEIGHT / 2)} ${String(widthOf(map) - 40)} ${String(HEIGHT)}`}
      className="w-full"
      aria-hidden="true"
    >
      {rails.map(({ line, d }) => (
        <g
          key={d}
          fill="none"
          stroke={manifest.tracks.find((track) => track.name === line)?.color}
          strokeWidth="13"
        >
          <path d={d} />
          <path
            d={d}
            className="mini-train"
            stroke="var(--ar-bg-raised)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="14 166"
          />
        </g>
      ))}
      {manifest.tracks.flatMap(({ color, steps }, line) =>
        steps
          .filter((id) => !manifest.tracks.slice(0, line).some((track) => track.steps.includes(id)))
          .map((id) => (
            <circle
              key={id}
              cx={positions[id]?.[0]}
              cy={positions[id]?.[1]}
              r={interchanges.includes(id) ? 15 : 12}
              fill="var(--ar-bg-raised)"
              stroke={interchanges.includes(id) ? "var(--ar-fg)" : color}
              strokeWidth="6"
            />
          )),
      )}
    </svg>
  )
}

/** The ways in to the two maps, each on its own subdomain. */
export function MapDoors() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4">
      {DOORS.map(({ site, map, about }) => (
        <li key={site}>
          <a
            href={mapHref(site)}
            className="group/door flex h-full flex-col rounded-lg border border-line-strong bg-bg-raised p-3 transition-colors duration-200 hover:border-fg sm:p-4"
          >
            <MiniMap map={map} />
            <span className="mt-3 flex items-center justify-between text-xl font-medium tracking-[-0.03em] sm:text-2xl">
              {map.title}
              <ArrowUpRight className="size-5 transition-transform duration-200 group-hover/door:translate-x-0.5 group-hover/door:-translate-y-0.5" />
            </span>
            <span className="mt-0.5 text-sm text-pretty text-fg-muted">
              {about} · {Object.keys(map.manifest.nodes).length} stations
            </span>
          </a>
        </li>
      ))}
    </ul>
  )
}
