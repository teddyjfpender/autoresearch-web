"use client"

import { cn } from "@autoresearch/ui/lib/cn"
import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { ArrowUpRight } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

import type { MissionSummary } from "@/lib/mission-list"

export interface SeasonArea {
  id: string
  name: string
  story: string
  href: string
}

/** At most this many missions per tab; the rest are one click away on the area pages. */
const MAX_ROWS = 4

/**
 * The season's improvements beside the hero image. "All" lists every mission with a result,
 * best first; each area tab narrows the list and links through to that area.
 */
export function SeasonTabs({
  areas,
  missions,
}: {
  areas: readonly SeasonArea[]
  missions: readonly MissionSummary[]
}) {
  const [tab, setTab] = useState("all")
  const area = areas.find((item) => item.id === tab)
  const shown = missions
    .filter((mission) => area === undefined || mission.domain === area.id)
    .toSorted((a, b) => (b.figure ?? -1) - (a.figure ?? -1))
  const tabs = [{ id: "all", name: "All" }, ...areas]
  const visible = shown.slice(0, MAX_ROWS)
  const hidden = shown.length - visible.length

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label="Areas" className="flex flex-wrap gap-1.5">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setTab(item.id)
            }}
            className={cn(
              "inline-flex h-8 items-center rounded-full border px-3.5 text-sm transition-colors duration-300",
              tab === item.id
                ? "border-fg bg-fg text-bg"
                : "border-line text-fg-muted hover:border-line-strong hover:text-fg",
            )}
          >
            {item.name}
          </button>
        ))}
      </div>

      {/* An intro line, at most four rows (scrolling if the space beside the picture is short), a link. */}
      <div role="tabpanel" className="mt-6 flex min-h-0 flex-1 flex-col">
        <p className="line-clamp-2 h-10 max-w-md shrink-0 text-sm leading-5 text-fg-muted">
          {area === undefined
            ? "The best result on each mission this season, best first."
            : area.story}
        </p>
        <ol className="mt-4 min-h-0 overflow-y-auto border-t border-line">
          {visible.length === 0 ? (
            <li className="flex h-[4.25rem] items-center text-sm text-fg-faint">
              The first {area?.name.toLowerCase()} mission is being written.
            </li>
          ) : (
            visible.map((mission) => (
              <li key={mission.key} className="h-[4.25rem] border-b border-line">
                <Link href={mission.href} className="group/row flex h-full flex-col justify-center">
                  <div className="flex items-baseline justify-between gap-4">
                    <p className="min-w-0 truncate">
                      <span className="transition-colors group-hover/row:text-accent">
                        {mission.name}
                      </span>
                      {area === undefined ? (
                        <span className="ml-2 text-xs text-fg-faint">
                          {areas.find((item) => item.id === mission.domain)?.name}
                        </span>
                      ) : null}
                    </p>
                    <p
                      className={cn(
                        "shrink-0 text-xl font-light tracking-tight tabular",
                        mission.figure === null ? "text-fg-faint" : "text-accent",
                      )}
                    >
                      {mission.figure === null ? (
                        "open"
                      ) : (
                        <NumberTicker
                          key={`${tab}-${mission.key}`}
                          value={mission.figure}
                          suffix="%"
                        />
                      )}
                    </p>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-fg-faint">{mission.label}</p>
                </Link>
              </li>
            ))
          )}
        </ol>
        <p className="mt-4 h-5 shrink-0 text-sm">
          {area === undefined ? (
            hidden > 0 ? (
              <span className="text-fg-faint">
                + {String(hidden)} more {hidden === 1 ? "mission" : "missions"}: pick an area to see
                them
              </span>
            ) : null
          ) : (
            <a
              href={area.href}
              className="group/more inline-flex items-center gap-1.5 text-fg-muted transition-colors hover:text-fg"
            >
              Browse {area.name.toLowerCase()}
              {hidden > 0 ? ` (${String(shown.length)})` : ""}
              <ArrowUpRight className="size-3.5 transition-transform duration-300 group-hover/more:translate-x-0.5 group-hover/more:-translate-y-0.5" />
            </a>
          )}
        </p>
      </div>
    </div>
  )
}
