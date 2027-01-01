import { Button } from "@autoresearch/ui/components/button"
import { Container } from "@autoresearch/ui/components/layout"
import { Reveal } from "@autoresearch/ui/motion/reveal"
import { ArrowUpRight } from "lucide-react"

import type { Domain } from "@/data/domains"
import { SECTIONS } from "@/data/sections"
import type { MissionSummary } from "@/lib/mission-list"

import { MissionRow } from "../mission/mission-row"

/**
 * An area's missions, grouped into its sub-programmes: the group's name and purpose on the
 * left, its missions as rows on the right. Areas without missions get a short brief instead.
 */
export function MissionSections({
  area,
  missions,
  proposeUrl,
}: {
  area: Domain
  missions: readonly MissionSummary[]
  proposeUrl: string
}) {
  const sections = SECTIONS[area.id]
    .map((section) => ({
      ...section,
      missions: missions.filter((mission) => mission.section === section.id),
    }))
    .filter((section) => section.missions.length > 0)

  return (
    <section id="challenges" className="scroll-mt-24 pb-24">
      <Container>
        {sections.length === 0 ? (
          <Reveal>
            <div className="grid gap-8 rounded-2xl border border-dashed border-line-strong p-6 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-end">
              <div className="max-w-xl">
                <p className="text-label">In preparation</p>
                <h2 className="mt-4 text-3xl font-normal tracking-[-0.04em] sm:text-4xl">
                  The first {area.name.toLowerCase()} mission is being written.
                </h2>
                <p className="mt-4 text-fg-muted">
                  Every mission needs a fixed contract, a baseline and a score a judge can
                  reproduce. If you have a problem in this area that fits, propose it and help shape
                  the first one.
                </p>
              </div>
              <Button asChild variant="outline" className="self-start lg:self-end">
                <a href={proposeUrl} target="_blank" rel="noreferrer">
                  Propose a mission
                  <ArrowUpRight />
                </a>
              </Button>
            </div>
          </Reveal>
        ) : (
          <div className="space-y-16 sm:space-y-20">
            {sections.map((section, i) => (
              <Reveal key={section.id} delay={0.05 * i}>
                <div className="grid gap-6 border-t border-line pt-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-16">
                  <div className="lg:sticky lg:top-28 lg:self-start">
                    <p className="text-label">
                      {String(section.missions.length)}{" "}
                      {section.missions.length === 1 ? "mission" : "missions"}
                    </p>
                    <h2 className="mt-3 text-2xl font-normal tracking-[-0.03em] sm:text-3xl">
                      {section.name}
                    </h2>
                    <p className="mt-3 text-sm leading-relaxed text-fg-muted">{section.summary}</p>
                  </div>
                  <ul className="divide-y divide-line">
                    {section.missions.map((mission) => (
                      <li key={mission.key}>
                        <MissionRow mission={mission} />
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            ))}
            <div className="flex flex-col gap-4 border-t border-dashed border-line pt-8 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-fg-muted">
                Have a hard {area.name.toLowerCase()} problem with a clean, verifiable score?
              </p>
              <Button asChild variant="outline" className="self-start">
                <a href={proposeUrl} target="_blank" rel="noreferrer">
                  Propose a mission
                  <ArrowUpRight />
                </a>
              </Button>
            </div>
          </div>
        )}
      </Container>
    </section>
  )
}
