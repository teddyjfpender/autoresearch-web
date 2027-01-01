"use client"

import { MapConsole } from "@/features/console/console"
import { stationOf } from "@/features/console/map-spec"
import { StationFoot } from "@/features/console/station-frame"
import { pathIn, useBase, withinSite } from "@/features/console/use-base"
import type { Crew } from "@/lib/crew"
import type { StackManifest } from "@/lib/stack-manifest"
import { waysIn } from "@/lib/station"
import games from "../../../public/games.json"
import { GAMES_MAP } from "./games-map"
import { StationView } from "./station-view"

const progress: NonNullable<StackManifest["progress"]> = games.progress

/** Fetches a station's scene while the pointer or the focus is still on its stop. */
function warm(id: string) {
  if (progress[id]?.live !== true) return
  import("./stage")
    .then(({ warmScene }) => {
      warmScene(id)
    })
    .catch(() => {
      // Opening the station tries again, and says so if it fails.
    })
}

/** The games map. Each of its stations shows the work so far, live where it can be. */
export function GamesConsole({ initial, crew }: { initial: string | null; crew: Crew | null }) {
  const base = useBase("gaming")
  const pathOf = (id: string | null) => pathIn(base, id)
  return (
    <MapConsole
      map={GAMES_MAP}
      initial={initial}
      pathOf={pathOf}
      read={({ pathname }) => stationOf(GAMES_MAP, withinSite("gaming", pathname))}
      warm={warm}
      station={(slot) => {
        const shown = progress[slot.id]
        return shown === undefined ? null : (
          <StationView {...slot} pathOf={pathOf} progress={shown} />
        )
      }}
      foot={(id) => (
        <StationFoot
          note={progress[id]?.live === true ? progress[id].note : undefined}
          ways={waysIn(id)}
          crew={crew?.[id] ?? []}
        />
      )}
    />
  )
}
