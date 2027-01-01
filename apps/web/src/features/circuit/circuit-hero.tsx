import { formatNumber } from "@autoresearch/ui/lib/format"

import type { ReactNode } from "react"

import type { CircuitChallenge, CircuitTrack } from "@/data/circuit/schema"
import { formatProduct, formatToffoli, summarizeCircuits } from "@/lib/circuit"
import { routes } from "@/lib/routes"
import { formatDate } from "@/lib/dates"

import { ChallengeHeader } from "../challenge/challenge-header"
import { MissionFacts } from "../challenge/mission-facts"

/** The title sentence for one track. */
function leadFor(track: CircuitTrack) {
  const { best, reduction, reference } = summarizeCircuits(track)
  return reduction === null || reference === null
    ? null
    : {
        value: `${formatNumber(reduction * 100, 1)}%`,
        count: { to: Number((reduction * 100).toFixed(1)), decimals: 1, suffix: "%" },
        label: reference.kind === "first" ? "below the first circuit" : "below the baseline",
        hint:
          best === null
            ? null
            : `best ${formatProduct(best.score)} · ${
                reference.kind === "first"
                  ? `first circuit ${formatProduct(reference.circuit.score)}, ${formatDate(new Date(reference.circuit.unixTime * 1000).toISOString())}`
                  : `baseline ${formatProduct(reference.circuit.score)}, Low et al. 2025`
              } · Toffolis × qubits, lower is better`,
      }
}

/**
 * Compact header of a circuit challenge: the name, the track switch beneath it, and one leading
 * figure (how far the best circuit sits below the reference) for the selected track.
 */
export function CircuitHero({
  challenge,
  program,
  track,
  switcher,
}: {
  challenge: CircuitChallenge
  program: string
  track: CircuitTrack
  switcher: ReactNode
}) {
  const { best } = summarizeCircuits(track)
  const architectureName = new Map(challenge.architectures.map((item) => [item.id, item.name]))
  // The strongest published result for this track, in the harness's own units.
  const target =
    track.targets
      .map((item) => ({
        id: item.id,
        label: item.label,
        score: item.toffoliHarnessEquivalent * item.qubitsPublished,
      }))
      .toSorted((a, b) => a.score - b.score)[0] ?? null
  const lead = leadFor(track)

  return (
    <ChallengeHeader
      slug={challenge.slug}
      program={program}
      status={challenge.status}
      name={challenge.name}
      lead={lead}
      alternates={challenge.tracks
        .filter((item) => item.id !== track.id)
        .map((item) => ({
          id: item.id,
          lead: leadFor(item),
          description: `${challenge.headline} ${item.summary}`,
        }))}
      switcher={switcher}
      aside={
        <MissionFacts
          href={routes.challengeSection(challenge.slug, "details")}
          facts={[
            {
              label: "Record",
              value:
                best === null
                  ? "No circuit yet"
                  : (architectureName.get(best.architecture) ?? best.architecture),
              ...(best === null
                ? {}
                : {
                    hint: `${formatToffoli(best.toffoli)} Toffolis × ${formatNumber(best.qubits)} qubits`,
                  }),
            },
            {
              label: "Tried",
              value: `${formatNumber(track.circuits.length)} circuits`,
              hint: `${formatNumber(track.board.architectures.length)} architectures`,
            },
            target === null
              ? { label: "Next target", value: "None published" }
              : {
                  label:
                    best !== null && best.score <= target.score ? "Published best" : "Next target",
                  value:
                    best !== null && best.score <= target.score
                      ? `Beaten by ${formatNumber((1 - best.score / target.score) * 100, 0)}%`
                      : `${formatProduct(target.score)} to beat`,
                  hint: target.label,
                  emphasis: true,
                },
          ]}
        />
      }
      description={`${challenge.headline} ${track.summary}`}
    />
  )
}
