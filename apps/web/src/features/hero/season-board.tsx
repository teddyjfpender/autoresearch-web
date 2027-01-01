import { formatNumber } from "@autoresearch/ui/lib/format"
import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import Link from "next/link"

import { DOMAINS } from "@/data/domains"
import { CURRENT_SEASON } from "@/data/seasons"
import type { MissionSummary } from "@/lib/mission-list"

import { SeasonPatch } from "../mission/season-patch"

/**
 * The season's scoreboard: every mission with a result, best first, each as a bar that fills
 * to how far the baseline has moved. Open missions are counted underneath.
 */
export function SeasonBoard({ missions }: { missions: readonly MissionSummary[] }) {
  const scored = missions
    .filter((mission) => mission.figure !== null)
    .toSorted((a, b) => (b.figure ?? 0) - (a.figure ?? 0))
  const open = missions.length - scored.length
  const areaName = (id: string) => DOMAINS.find((domain) => domain.id === id)?.name ?? id

  return (
    <div className="rounded-2xl border border-line bg-bg-raised/70 p-5 backdrop-blur-sm sm:p-6">
      <div className="flex items-center gap-4">
        <SeasonPatch season={CURRENT_SEASON} className="size-12" />
        <div className="min-w-0">
          <p className="text-sm">{CURRENT_SEASON.name} board</p>
          <p className="text-xs text-fg-faint">
            Best result per mission, against its baseline · {formatNumber(missions.length)} missions
          </p>
        </div>
        <span className="ml-auto hidden shrink-0 items-center gap-1.5 text-xs text-fg-faint sm:inline-flex">
          <span aria-hidden className="size-1.5 animate-pulse-dot rounded-full bg-accent" />
          Refreshed every 5 min
        </span>
      </div>

      <ol className="mt-5 space-y-3.5">
        {scored.map((mission, i) => (
          <li key={mission.key}>
            <Link href={mission.href} className="group/bar block">
              <div className="flex items-baseline justify-between gap-4">
                <p className="min-w-0 truncate text-sm">
                  <span className="mr-2 font-mono text-xs text-fg-faint tabular">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="transition-colors group-hover/bar:text-accent">
                    {mission.name}
                  </span>
                  <span className="ml-2 text-xs text-fg-faint">{areaName(mission.domain)}</span>
                </p>
                <p className="shrink-0 text-xl font-light tracking-tight text-accent tabular">
                  <NumberTicker value={mission.figure ?? 0} suffix="%" delay={0.6 + i * 0.12} />
                </p>
              </div>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-strong">
                <div
                  className="h-full origin-left animate-[bar-in_1.6s_var(--ar-ease-out-expo)_both] rounded-full bg-accent motion-reduce:animate-none"
                  style={{
                    width: `${String(Math.min(100, mission.figure ?? 0))}%`,
                    animationDelay: `${String(0.6 + i * 0.12)}s`,
                  }}
                />
              </div>
              <p className="mt-1 text-xs text-fg-faint">{mission.label}</p>
            </Link>
          </li>
        ))}
      </ol>

      {open > 0 ? (
        <p className="mt-5 border-t border-line pt-4 text-xs text-fg-faint">
          {formatNumber(open)} {open === 1 ? "mission is" : "missions are"} still open: no one has
          beaten the baseline yet.
        </p>
      ) : null}
    </div>
  )
}
