import { Container } from "@autoresearch/ui/components/layout"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { Reveal } from "@autoresearch/ui/motion/reveal"
import { SplitText } from "@autoresearch/ui/motion/split-text"
import { ChevronRight } from "lucide-react"

import type { Domain } from "@/data/domains"
import { CURRENT_SEASON } from "@/data/seasons"
import { rootHref } from "@/lib/domain-url"
import type { MissionSummary } from "@/lib/mission-list"

import { AreaIllustration } from "../illustration/area-illustration"
import { SeasonPatch } from "../mission/season-patch"

/**
 * Compact header of an area's page: the name and what is raced in it on the left; the season
 * and two figures on the right, so the missions start within the first screen.
 */
export function DomainHero({
  area,
  missions,
}: {
  area: Domain
  missions: readonly MissionSummary[]
}) {
  const best = missions.reduce<MissionSummary | null>(
    (top, mission) =>
      mission.figure !== null && (top === null || mission.figure > (top.figure ?? 0))
        ? mission
        : top,
    null,
  )
  const figures = [
    {
      label: "Missions",
      value: missions.length === 0 ? "Soon" : formatNumber(missions.length),
    },
    {
      label: "Best result",
      value: best === null ? "—" : `${formatNumber(best.figure ?? 0, 0)}%`,
      hint: best?.name,
    },
  ]
  return (
    <section className="relative pt-24 pb-12 sm:pt-28 sm:pb-16">
      <Container>
        <Reveal y={8}>
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1.5 font-mono text-xs text-fg-faint">
              <li>
                <a href={rootHref("/")} className="transition-colors hover:text-fg">
                  Areas
                </a>
              </li>
              <li aria-hidden>
                <ChevronRight className="size-3" />
              </li>
              <li aria-current="page" className="text-fg-muted">
                {area.id}
              </li>
            </ol>
          </nav>
        </Reveal>
        <div className="mt-8 grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:gap-16">
          <div className="max-w-2xl">
            <h1 className="text-[clamp(2.75rem,7vw,5.5rem)] leading-[0.92] font-normal tracking-[-0.055em]">
              <SplitText text={area.name} />
            </h1>
            <Reveal delay={0.15}>
              <p className="mt-5 text-lg leading-relaxed text-fg-muted">{area.story}</p>
            </Reveal>
            <Reveal delay={0.25}>
              <div className="mt-8 flex items-end gap-6 sm:gap-8">
                <SeasonPatch season={CURRENT_SEASON} className="size-14" />
                <dl className="flex gap-6 sm:gap-8">
                  {figures.map((figure) => (
                    <div key={figure.label} className="border-l border-line pl-4">
                      <dt className="text-label">{figure.label}</dt>
                      <dd className="mt-1 text-2xl font-light tracking-tight tabular sm:text-3xl">
                        {figure.value}
                      </dd>
                      {figure.hint === undefined ? null : (
                        <dd className="mt-0.5 max-w-[10rem] truncate text-xs text-fg-faint">
                          {figure.hint}
                        </dd>
                      )}
                    </div>
                  ))}
                </dl>
              </div>
            </Reveal>
          </div>
          <Reveal delay={0.1}>
            <AreaIllustration area={area.id} className="w-full text-fg-muted" />
          </Reveal>
        </div>
      </Container>
    </section>
  )
}
