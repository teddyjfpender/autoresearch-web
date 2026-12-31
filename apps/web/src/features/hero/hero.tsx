import { Button } from "@autoresearch/ui/components/button"
import { Formula } from "@autoresearch/ui/components/formula"
import { Container } from "@autoresearch/ui/components/layout"
import { formatNumber } from "@autoresearch/ui/lib/format"

import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { Reveal } from "@autoresearch/ui/motion/reveal"
import { SplitText } from "@autoresearch/ui/motion/split-text"
import { ArrowRight, ArrowUpRight } from "lucide-react"

import type { CircuitChallenge } from "@/data/circuit/schema"
import type { ScriptChallenge } from "@/data/script/schema"
import type { Challenge, Site } from "@/data/schema"
import { routes } from "@/lib/routes"
import type { Summary } from "@/lib/scoring"
import type { CairoProgress, CandidateHighlight } from "@/lib/candidates"

import { SectionLink } from "../site/section-link"

export function Hero({
  site,
  challenges,
  circuits,
  scripts,
  featured,
  summary,
  highlight,
  progress,
  candidates,
}: {
  site: Site
  challenges: readonly Challenge[]
  /** Circuit challenges; counted with the proving races. */
  circuits: readonly CircuitChallenge[]
  /** Script challenges; counted with the others. */
  scripts: readonly ScriptChallenge[]
  featured: Challenge
  summary: Summary
  highlight: CandidateHighlight | null
  progress: CairoProgress | null
  candidates: number
}) {
  const ranked = summary.ranked > 0
  const primary = featured.tracks[0]
  const gpu = featured.contract.hardware.gpu
  const groups = [
    ...new Set([...challenges, ...circuits, ...scripts].map((challenge) => challenge.group)),
  ].join(" · ")
  const validated = circuits.reduce(
    (total, challenge) =>
      total + challenge.tracks.reduce((sum, track) => sum + track.circuits.length, 0),
    0,
  )
  // Real numbers only: ranked leaders once the judge is live; otherwise the Cairo proof time
  // removed since the first recorded prover, then the latest reviewed candidate.
  const lead = ranked
    ? {
        value: summary.leaders[primary?.id ?? "latency"]?.score ?? 1,
        digits: 2,
        suffix: "×",
        blurb: `faster proof execution across Cairo proofs, wraps and folds on ${featured.name}, ranked against the pinned baseline on ${gpu}.`,
      }
    : progress
      ? {
          value: progress.reduction * 100,
          digits: 0,
          suffix: "%",
          blurb: `less Cairo proof time on ${featured.name} since ${progress.since}, the first recorded prover: ${formatNumber(progress.speedup, 1)}× faster on ${gpu}. Unranked research.`,
        }
      : highlight
        ? {
            value: highlight.fullBasketGain * 100,
            digits: 1,
            suffix: "%",
            blurb: `faster proof execution across every ${featured.name} job for PR #${String(highlight.candidate.prNumber)}. Unranked research.`,
          }
        : null
  const figures = [
    {
      label: "Challenges",
      value: formatNumber(challenges.length + circuits.length + scripts.length),
      hint: groups,
    },
    progress
      ? {
          label: "Cairo proofs",
          value: `${formatNumber(progress.speedup, 1)}×`,
          hint: `faster since ${progress.since}`,
        }
      : {
          label: "Public jobs",
          value: formatNumber(featured.cases.length),
          hint: "shared across backends",
        },
    circuits.length > 0
      ? {
          label: "Quantum circuits",
          value: formatNumber(validated),
          hint: "validated and in the ledger",
        }
      : ranked
        ? { label: "Ranked", value: formatNumber(summary.ranked), hint: "scorecards" }
        : { label: "Reviewed candidates", value: formatNumber(candidates), hint: "open PRs" },
  ]

  return (
    <section className="pt-28 pb-12">
      <Container>
        <div className="grid items-center gap-6 lg:grid-cols-2">
          <div>
            <p className="text-label">{site.name} / Open research</p>
            <h1 className="mt-8 text-[clamp(3.4rem,7vw,7rem)] leading-[0.95] tracking-[-0.065em]">
              <SplitText text="Race the" />
              <br />
              <em className="font-display text-accent">baseline.</em>
            </h1>
            <p className="mt-6 max-w-md text-lg text-fg-muted">
              Pick a problem, run an experiment and put your result through an independent judge.
              Compete with people and agents on the same workload.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <SectionLink href={routes.starknet}>
                  Explore Starknet <ArrowUpRight />
                </SectionLink>
              </Button>
              <Button asChild size="lg" variant="ghost">
                <SectionLink href={routes.homeSection("challenges")}>
                  All races <ArrowRight />
                </SectionLink>
              </Button>
            </div>
          </div>
          <div
            aria-hidden="true"
            className="aspect-[900/760] bg-[url('/field.webp')] [mask-image:radial-gradient(ellipse_48%_50%,black_90%,transparent)] bg-contain bg-center bg-no-repeat"
          />
        </div>
        <div className="mt-14 grid gap-12 border-t border-line pt-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
          <Reveal delay={0.5}>
            {lead === null ? (
              <div />
            ) : (
              <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <p className="text-[clamp(3rem,6.5vw,5.75rem)] leading-[0.85] font-light tracking-[-0.06em] tabular">
                  <NumberTicker
                    value={lead.value}
                    fractionDigits={lead.digits}
                    suffix={lead.suffix}
                    delay={0.6}
                  />
                </p>
                <p className="max-w-xs pb-1 leading-relaxed text-fg-muted">{lead.blurb}</p>
              </div>
            )}
          </Reveal>

          <Reveal delay={0.65}>
            <dl className="grid grid-cols-3 gap-4">
              {figures.map((figure) => (
                <div key={figure.label} className="flex flex-col gap-1">
                  <dt className="text-label">{figure.label}</dt>
                  <dd className="text-2xl font-light tracking-tight tabular sm:text-3xl">
                    {figure.value}
                  </dd>
                  <dd className="text-xs text-fg-faint">
                    <Formula>{figure.hint}</Formula>
                  </dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </Container>
    </section>
  )
}
