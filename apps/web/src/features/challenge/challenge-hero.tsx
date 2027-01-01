import { formatNumber } from "@autoresearch/ui/lib/format"

import type { Challenge } from "@/data/schema"
import { ratiosFor, scoreFor, type CairoProgress, type Candidate } from "@/lib/candidates"
import type { Summary } from "@/lib/scoring"

import { ChallengeHeader } from "./challenge-header"
import { BackendSwitcher } from "./backend-switcher"

/**
 * Compact challenge header: identity, one line of context, and one leading figure. The
 * chart and leaderboard follow directly below in the board.
 */
export function ChallengeHero({
  challenge,
  program,
  summary,
  candidates,
  progress,
}: {
  challenge: Challenge
  program: string
  summary: Summary
  candidates: readonly Candidate[]
  progress: CairoProgress | null
}) {
  const focus = challenge.focus
  const best = (bucket: string) =>
    candidates
      .filter((candidate) => ratiosFor(candidate, bucket) !== null)
      .toSorted(
        (a, b) => (scoreFor(b, "latency", bucket) ?? 0) - (scoreFor(a, "latency", bucket) ?? 0),
      )[0]
  const basketLeader = best("basket")
  const speedup = (candidate: Candidate | undefined, bucket: string) =>
    candidate === undefined
      ? "—"
      : `${formatNumber(scoreFor(candidate, "latency", bucket) ?? 1, 3)}×`

  // The one leading figure is proof execution time: the scored clock of this epoch.
  const trackLeader = challenge.tracks
    .map((track) => ({ track, score: summary.leaders[track.id]?.score }))
    .filter(
      (item): item is { track: (typeof challenge.tracks)[number]; score: number } =>
        item.score !== undefined,
    )
    .toSorted((a, b) => b.score - a.score)[0]
  const lead =
    summary.ranked > 0 && trackLeader !== undefined
      ? {
          value: `${formatNumber(trackLeader.score, 2)}×`,
          count: { to: Number(trackLeader.score.toFixed(2)), decimals: 2, suffix: "×" },
          label: `faster on the ${trackLeader.track.name.toLowerCase()} track`,
          hint: `${formatNumber(summary.ranked)} ranked scorecards · against the pinned baseline`,
        }
      : progress
        ? {
            value: `${formatNumber(progress.speedup, 1)}×`,
            count: { to: Number(progress.speedup.toFixed(1)), decimals: 1, suffix: "×" },
            label: `faster at ${focus.label}s since ${progress.since}`,
            hint: `${String(Math.round(progress.reduction * 100))}% less proof time · best reviewed candidate against ${progress.since}, the first recorded prover`,
          }
        : basketLeader !== undefined
          ? {
              value: speedup(basketLeader, "basket"),
              label: "faster across every job",
              hint: `PR #${String(basketLeader.prNumber)} · all jobs`,
            }
          : null

  return (
    <ChallengeHeader
      slug={challenge.slug}
      program={program}
      status={challenge.status}
      name={challenge.name}
      lead={lead}
      switcher={<BackendSwitcher challenge={challenge} />}
      meta={`1× ${challenge.contract.hardware.gpu} · ${challenge.contract.draft ? `${challenge.contract.epoch} · staging` : challenge.contract.epoch}`}
      description={challenge.summary}
    />
  )
}
