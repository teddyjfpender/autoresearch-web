import type { Season } from "@/data/seasons"

import { MissionPatch } from "./mission-patch"

/** The patch of a season. A placeholder crest until the designed artwork arrives. */
export function SeasonPatch({ season, className }: { season: Season; className?: string }) {
  return (
    <MissionPatch
      slug={season.id}
      name={`autoresearch · ${season.name}`}
      label={String(season.year)}
      {...(className === undefined ? {} : { className })}
    />
  )
}
