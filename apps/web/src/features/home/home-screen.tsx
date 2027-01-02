import { Container } from "@autoresearch/ui/components/layout"
import { Reveal } from "@autoresearch/ui/motion/reveal"
import Image from "next/image"

import { CURRENT_SEASON } from "@/data/seasons"
import type { StwoEthereumChallenge } from "@/data/stwo-ethereum/source"
import type { Crew } from "@/lib/crew"
import type { MissionSummary } from "@/lib/mission-list"

import hero from "../../../public/art/hero.png"
import { LatestRuns } from "./latest-runs"
import { LeadMission } from "./lead-mission"
import { MapDoors } from "./map-doors"
import { Ride } from "./ride"
import { StackList } from "./stack-list"

/**
 * The landing page. The first screen holds the sketch, the mission that is open and the name; the
 * rest of the stack follows underneath.
 */
export function HomeScreen({
  missions,
  challenge,
  crew,
}: {
  missions: readonly MissionSummary[]
  challenge: StwoEthereumChallenge | null
  crew: Crew | null
}) {
  const lead = missions[0]
  return (
    <>
      <section className="relative flex flex-col overflow-hidden pt-24 sm:pt-28">
        <Container className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-stretch lg:gap-20">
          <Reveal>
            <figure className="relative">
              <Image
                src={hero}
                alt="Ink sketch of a cowboy holding his hat as a flying saucer hovers over the desert"
                priority
                sizes="(min-width: 1024px) 55vw, 100vw"
                className="rodeo h-auto w-full"
              />
            </figure>
          </Reveal>

          {/* On the widest screens the picture alone sets the hero's height: this column is taken out of
            the flow and pinned to the picture's top, so more missions never move anything. */}
          <div className="xl:relative">
            <div className="flex flex-col xl:absolute xl:inset-0">
              <Reveal delay={0.15}>
                <p className="font-display text-lg text-fg-faint italic">
                  {CURRENT_SEASON.name}, so far
                </p>
                <h2 className="mt-2 text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.05] font-normal tracking-[-0.035em] text-balance">
                  Hard problems, measured in public.
                </h2>
                <p className="mt-4 max-w-lg text-pretty text-fg-muted">
                  Two maps of open work. Pick a station, hand it to your agent and help beat the
                  best result so far.
                </p>
              </Reveal>
              <Reveal delay={0.25} className="mt-6 flex min-h-0 flex-1 flex-col">
                <MapDoors />
                {lead === undefined ? null : <LeadMission mission={lead} />}
                {challenge === null ? null : <LatestRuns challenge={challenge} />}
              </Reveal>
            </div>
          </div>
        </Container>
        {/* The name runs the full width of the screen, like the footer's wordmark. */}
        <h1 className="shrink-0 pt-10 pb-[0.06em] text-center text-[14.6vw] leading-[0.82] font-normal tracking-[-0.07em] whitespace-nowrap sm:pt-14">
          autoresearch
          <span className="font-display text-accent italic">.fun</span>
        </h1>
      </section>
      <StackList lead={lead} challenge={challenge} crew={crew} />
      {lead === undefined ? null : <Ride to={lead.href} />}
    </>
  )
}
