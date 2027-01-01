import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

import { MISSION_PATCHES } from "@/data/seasons"
import type { MissionSummary } from "@/lib/mission-list"

import { StatusBadge } from "../challenge/status-badge"
import { MissionPatch } from "./mission-patch"

/**
 * One mission as a row: name, status and one sentence on the left, its number on the right.
 * Missions raced on several backends list them as chips; the whole row links to the mission.
 */
export function MissionRow({ mission }: { mission: MissionSummary }) {
  const ownPatch = MISSION_PATCHES.has(mission.key)
  return (
    <div className="group/row relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-3 py-6 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-center sm:py-7">
      <div className="flex min-w-0 items-start gap-5">
        {ownPatch ? (
          <MissionPatch
            slug={mission.key}
            name={mission.name}
            label={mission.domain.toUpperCase()}
            className="size-14 shrink-0"
          />
        ) : null}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h3 className="text-xl font-normal tracking-[-0.03em] transition-transform duration-500 ease-out-expo group-hover/row:translate-x-1 sm:text-2xl">
              <Link href={mission.href} className="after:absolute after:inset-0">
                {mission.name}
              </Link>
            </h3>
            <StatusBadge status={mission.status} />
          </div>
          <p className="mt-1.5 max-w-xl text-sm text-fg-muted">{mission.headline}</p>
          {mission.backends.length > 1 ? (
            <ul className="relative z-10 mt-3 flex flex-wrap gap-1.5" aria-label="Backends">
              {mission.backends.map((backend) => (
                <li key={backend.id}>
                  <Link
                    href={backend.href}
                    className="inline-flex h-6 items-center rounded-full border border-line px-2.5 font-mono text-[11px] text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                  >
                    {backend.id}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <div className="col-span-2 sm:col-span-1 sm:text-right">
        <p
          className={
            mission.figure === null
              ? "text-2xl leading-none font-light tracking-[-0.04em] text-fg-faint sm:text-3xl"
              : "text-2xl leading-none font-light tracking-[-0.04em] text-accent tabular sm:text-3xl"
          }
        >
          {mission.figure === null ? "Open" : <NumberTicker value={mission.figure} suffix="%" />}
        </p>
        <p className="mt-1 text-xs text-fg-faint">{mission.label}</p>
      </div>
      <span
        aria-hidden
        className="col-start-2 row-start-1 inline-flex size-8 items-center justify-center rounded-full border border-line-strong transition-[transform,background-color,color] duration-500 ease-out-expo group-hover/row:rotate-45 group-hover/row:bg-fg group-hover/row:text-bg sm:col-start-3 sm:row-start-auto"
      >
        <ArrowUpRight className="size-3.5" />
      </span>
    </div>
  )
}
