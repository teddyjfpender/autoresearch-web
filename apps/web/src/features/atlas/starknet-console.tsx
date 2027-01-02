"use client"

import Link from "next/link"

import { MapConsole } from "@/features/console/console"
import { stationOf } from "@/features/console/map-spec"
import { StationFoot } from "@/features/console/station-frame"
import { pathIn, useBase, withinSite } from "@/features/console/use-base"
import type { Crew } from "@/lib/crew"
import { routes } from "@/lib/routes"
import type { StackManifest } from "@/lib/stack-manifest"
import starknet from "../../../public/starknet.json"
import { STARKNET_MAP } from "./starknet-map"
import { StarknetStation } from "./starknet-station"

const progress: NonNullable<StackManifest["progress"]> = starknet.progress

/** The Starknet map. Each of its stations shows what it hands on and what has been measured. */
export function StarknetConsole({ initial, crew }: { initial: string | null; crew: Crew | null }) {
  const base = useBase("starknet")
  const pathOf = (id: string | null) => pathIn(base, id)
  return (
    <MapConsole
      map={STARKNET_MAP}
      initial={initial}
      pathOf={pathOf}
      read={({ pathname }) => stationOf(STARKNET_MAP, withinSite("starknet", pathname))}
      // Stations were once named by the fragment, as in /starknet#cairo.
      moved={({ hash }) => stationOf(STARKNET_MAP, hash.slice(1))}
      tools={<Link href={routes.proofs}>Explore the proof atlas →</Link>}
      station={(slot) => <StarknetStation {...slot} pathOf={pathOf} progress={progress[slot.id]} />}
      foot={(id) => <StationFoot crew={crew?.[id] ?? []} />}
    />
  )
}
