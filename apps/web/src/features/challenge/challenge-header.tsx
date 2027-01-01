import { Container } from "@autoresearch/ui/components/layout"
import { Reveal } from "@autoresearch/ui/motion/reveal"
import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { ChevronRight } from "lucide-react"

import type { ReactNode } from "react"

import type { Challenge } from "@/data/schema"
import { CURRENT_SEASON, MISSION_PATCHES } from "@/data/seasons"
import { routes } from "@/lib/routes"

import { MissionPatch } from "../mission/mission-patch"
import { SeasonPatch } from "../mission/season-patch"
import { SectionLink } from "../site/section-link"
import { StatusBadge } from "./status-badge"

export interface HeaderLead {
  /** The figure the title states, e.g. "64.1%" or "2.4×". */
  value: string
  /** Finishes the sentence "<name> is now <value> <label>.", e.g. "below the baseline". */
  label: string
  /** One short line of context, e.g. "3.59M vs 9.98M". */
  hint?: string | null
  /** Replaces "is now" when the sentence needs another verb, e.g. "has not yet beaten Stwo at". */
  verb?: string
  /** When set, the figure counts up to this number on load instead of showing `value`. */
  count?: { to: number; decimals: number; suffix: string }
}

/**
 * Shared header of every mission page. The title states the result as a sentence ("FeMoco walk
 * step is now 64.1% below the baseline."), with the figure counted up and marked like a
 * highlighter, so the page is understood from its first line. Kept short so the board starts
 * at eye level.
 */
export function ChallengeHeader({
  slug,
  program,
  status,
  name,
  lead,
  switcher,
  meta,
  description,
  aside,
  alternates,
}: {
  slug: string
  /** The area the mission belongs to, printed on its patch. */
  program: string
  status: Challenge["status"]
  name: string
  lead: HeaderLead | null
  switcher?: ReactNode
  /** Quiet context beside the switcher (hardware, epoch, provisional board). */
  meta?: ReactNode
  description: ReactNode
  /** A small figure beside the copy, such as how the best result was reached. */
  aside?: ReactNode
  /** The other tracks' title and description, so the header reserves room for the tallest. */
  alternates?: readonly { id: string; lead: HeaderLead | null; description: ReactNode }[]
}) {
  return (
    <section id="overview" className="relative scroll-mt-24 pt-24 pb-8 sm:pt-28 sm:pb-10">
      <Container>
        <Reveal y={8}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Breadcrumb">
              <ol className="flex items-center gap-1.5 font-mono text-xs text-fg-faint">
                <li>
                  <SectionLink href={routes.home} className="transition-colors hover:text-fg">
                    Missions
                  </SectionLink>
                </li>
                <li aria-hidden>
                  <ChevronRight className="size-3" />
                </li>
                <li aria-current="page" className="text-fg-muted">
                  {slug}
                </li>
              </ol>
            </nav>
            <div className="flex items-center gap-2.5">
              {MISSION_PATCHES.has(slug) ? (
                <MissionPatch
                  slug={slug}
                  name={name}
                  label={program.toUpperCase()}
                  className="size-7"
                />
              ) : (
                <SeasonPatch season={CURRENT_SEASON} className="size-7" />
              )}
              <span className="font-mono text-xs text-fg-faint">{CURRENT_SEASON.name}</span>
              <StatusBadge status={status} />
            </div>
          </div>
        </Reveal>

        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_23.5rem] lg:items-start lg:gap-16">
          <div className="max-w-5xl min-w-0">
            {/* Every variant's title and description share one grid cell; the inactive ones are
                invisible, so the block is always as tall as the tallest and switching never
                moves the page below. */}
            <div className="grid">
              {(alternates ?? []).map((alt) => (
                <div key={alt.id} aria-hidden className="invisible col-start-1 row-start-1">
                  <Copy name={name} lead={alt.lead} description={alt.description} still />
                </div>
              ))}
              <div className="col-start-1 row-start-1">
                <Copy name={name} lead={lead} description={description} />
              </div>
            </div>
            {switcher === undefined && meta === undefined ? null : (
              <Reveal y={8} delay={0.2}>
                <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                  {switcher}
                  {meta === undefined ? null : (
                    <span className="text-xs text-fg-faint">{meta}</span>
                  )}
                </div>
              </Reveal>
            )}
          </div>
          {aside === undefined ? null : (
            <Reveal delay={0.3} className="hidden lg:block">
              {aside}
            </Reveal>
          )}
        </div>
      </Container>
    </section>
  )
}

/** The title sentence, its context line and the description. `still` skips the animations. */
function Copy({
  name,
  lead,
  description,
  still = false,
}: {
  name: string
  lead: HeaderLead | null
  description: ReactNode
  still?: boolean
}) {
  const title = (
    <h1 className="text-[clamp(2rem,4.2vw,3.5rem)] leading-[1.1] font-normal tracking-[-0.04em] text-balance">
      {name}
      {lead === null ? null : (
        <>
          <span className="text-fg-faint"> {lead.verb ?? "is now"} </span>
          <span className="result-mark relative inline-block px-[0.12em] text-accent tabular">
            {lead.count === undefined || still ? (
              lead.value
            ) : (
              <NumberTicker
                value={lead.count.to}
                fractionDigits={lead.count.decimals}
                suffix={lead.count.suffix}
                delay={0.35}
              />
            )}
          </span>{" "}
          <span className="text-fg-faint">{lead.label}.</span>
        </>
      )}
    </h1>
  )
  const hint =
    lead?.hint === null || lead?.hint === undefined ? null : (
      <p className="mt-3 font-mono text-xs text-fg-faint tabular">{lead.hint}</p>
    )
  const body = <p className="mt-5 max-w-2xl leading-relaxed text-fg-muted">{description}</p>
  if (still)
    return (
      <>
        {title}
        {hint}
        {body}
      </>
    )
  return (
    <>
      <Reveal y={10}>{title}</Reveal>
      {hint === null ? null : <Reveal delay={0.1}>{hint}</Reveal>}
      <Reveal delay={0.15}>{body}</Reveal>
    </>
  )
}
