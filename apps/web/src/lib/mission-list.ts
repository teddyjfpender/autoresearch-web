import type { Route } from "next"

import type { CircuitChallenge } from "@/data/circuit/schema"
import { getCircuitChallenges } from "@/data/circuit/source"
import { DOMAIN_OF, type DomainId } from "@/data/domains"
import { GROUP_HEADLINES } from "@/data/sections"
import type { Challenge } from "@/data/schema"
import { getChallenges } from "@/data/source"
import { getQsbChallenges } from "@/data/qsb/server"
import { cheapestAt, type QsbChallenge } from "@/data/qsb/source"
import { bestRun, getIbexChallenges, type IbexChallenge } from "@/data/ibex/source"
import {
  getStwoEthereumChallenges,
  leaderboard as ethLeaderboard,
  type StwoEthereumChallenge,
} from "@/data/stwo-ethereum/source"
import { getTurbineChallenges, turbineRecord, type TurbineChallenge } from "@/data/turbine/source"
import { summarizeCircuits } from "@/lib/circuit"
import { missionHref } from "@/lib/domain-url"
import { routes } from "@/lib/routes"
import { loadShowcaseEntries } from "@/lib/showcase-data"

/** One mission as every list on the site shows it: one number, one sentence, one link. */
export interface MissionSummary {
  /** Stable key: the slug, or the group for missions raced on several backends. */
  key: string
  domain: DomainId
  section: string
  name: string
  headline: string
  href: Route
  status: Challenge["status"]
  /** The improvement so far as a percentage, or null while the baseline is unbeaten. */
  figure: number | null
  label: string
  /** The score itself, for a mission led by its measurement rather than an improvement. */
  score?: { value: number; decimals: number; suffix: string }
  /** The backends the mission is raced on, when there is more than one. */
  backends: readonly { id: string; href: Route }[]
}

function provingMissions(
  entries: Awaited<ReturnType<typeof loadShowcaseEntries>>,
): MissionSummary[] {
  const groups = new Map<string, typeof entries>()
  for (const entry of entries) {
    groups.set(entry.challenge.group, [...(groups.get(entry.challenge.group) ?? []), entry])
  }
  return [...groups].map(([group, items]) => {
    const scored = items.map(({ challenge, progress, highlight }) =>
      progress
        ? { figure: progress.reduction * 100, label: `less ${challenge.focus.label} time` }
        : highlight
          ? { figure: (1 - 1 / (1 + highlight.fullBasketGain)) * 100, label: "less proof time" }
          : { figure: null, label: "No one has beaten the baseline yet" },
    )
    const bestIndex = scored.reduce(
      (best, item, i) => ((item.figure ?? -1) > (scored[best]?.figure ?? -1) ? i : best),
      0,
    )
    const lead = items[bestIndex] ?? items[0]
    const first = items[0]
    const best = scored[bestIndex]
    const copy = GROUP_HEADLINES[group]
    return {
      key: group,
      domain: DOMAIN_OF.proof,
      section: "stark",
      name: copy?.name ?? group,
      headline: copy?.headline ?? first?.challenge.headline ?? "",
      href: routes.challenge(first?.challenge.slug ?? ""),
      status: lead?.challenge.status ?? "staging",
      figure: best?.figure ?? null,
      label:
        best?.figure === null || best === undefined || lead === undefined
          ? (best?.label ?? "")
          : `${best.label} · ${lead.challenge.backend.toUpperCase()}`,
      backends: items.map(({ challenge }) => ({
        id: challenge.backend.toUpperCase(),
        href: routes.challenge(challenge.slug),
      })),
    }
  })
}

function circuitMission(challenge: CircuitChallenge): MissionSummary {
  const lead = challenge.tracks
    .map((track) => summarizeCircuits(track))
    .reduce<ReturnType<typeof summarizeCircuits> | null>(
      (most, item) =>
        item.reduction !== null && (most === null || item.reduction > (most.reduction ?? 0))
          ? item
          : most,
      null,
    )
  const reduction = lead?.reduction ?? null
  const beaten = reduction !== null && reduction > 0
  return {
    key: challenge.slug,
    domain: DOMAIN_OF.circuit,
    section: "chemistry",
    name: challenge.name,
    headline: challenge.headline,
    href: routes.challenge(challenge.slug),
    status: challenge.status,
    figure: beaten ? reduction * 100 : null,
    label: !beaten
      ? "No circuit has beaten the baseline yet"
      : lead?.reference?.kind === "baseline"
        ? "below the published baseline"
        : "better than the first circuit",
    backends: [],
  }
}

function turbineMission(challenge: TurbineChallenge): MissionSummary {
  const record = turbineRecord(challenge)
  const lift = record?.comparison?.improvement_percent ?? null
  return {
    key: challenge.slug,
    domain: DOMAIN_OF.turbine,
    section: "hydro",
    name: challenge.name,
    headline: challenge.headline,
    href: routes.challenge(challenge.slug),
    status: challenge.status,
    figure: lift,
    label: lift === null ? "No design has beaten the reference yet" : "above the matched reference",
    backends: [],
  }
}

function qsbMission(challenge: QsbChallenge): MissionSummary {
  // GPU time saved against the paper's Config A at no less security: the only measure Config A
  // shares with the judge (it was measured on GPUs, never priced in sats).
  const configA = challenge.configA
  const record = cheapestAt(challenge.designs, configA.preimageBits)
  const hours = record?.cost.gpu_hours_rtx4090 ?? null
  const figure = hours === null ? null : (1 - hours / configA.gpuHours) * 100
  return {
    key: challenge.slug,
    domain: DOMAIN_OF.qsb,
    section: "bitcoin",
    name: challenge.name,
    headline: challenge.headline,
    href: routes.challenge(challenge.slug),
    status: challenge.status,
    figure: figure !== null && figure > 0 ? figure : null,
    label:
      figure === null || figure <= 0
        ? "No design has beaten the paper's Config A yet"
        : "less GPU time than the paper's Config A, at the same security",
    backends: [],
  }
}

function ibexMission(challenge: IbexChallenge): MissionSummary {
  const best = bestRun(challenge.runs, "alu")
  const gain = best?.improvement ?? null
  return {
    key: challenge.slug,
    domain: DOMAIN_OF.ibex,
    section: "cores",
    name: challenge.name,
    headline: challenge.headline,
    href: routes.challenge(challenge.slug),
    status: challenge.status,
    figure: gain === null || gain <= 1 ? null : (gain - 1) * 100,
    label:
      gain === null || gain <= 1
        ? "No candidate has beaten Ibex yet"
        : "smaller area × delay than Ibex's ALU, proven equivalent",
    backends: [],
  }
}

function stwoEthereumMission(challenge: StwoEthereumChallenge): MissionSummary {
  const best = ethLeaderboard(challenge)[0]
  return {
    key: challenge.slug,
    domain: DOMAIN_OF.stwoEthereum,
    section: "stark",
    name: challenge.name,
    headline: challenge.headline,
    href: missionHref(challenge.slug),
    status: challenge.status,
    // The label carries the record itself, so there is no separate improvement figure.
    figure: null,
    label:
      best === undefined
        ? "No complete basket yet"
        : `${best.mean.toFixed(2)} s mean ticket to root over 15 mainnet blocks, one RTX PRO 6000`,
    ...(best === undefined ? {} : { score: { value: best.mean, decimals: 2, suffix: " s" } }),
    backends: [],
  }
}

/** Every mission on the site, in display order: proving, circuits, Bitcoin, energy, chips. */
export async function getMissions(): Promise<MissionSummary[]> {
  const [proofs, circuits, turbines] = await Promise.all([
    getChallenges(),
    getCircuitChallenges(),
    getTurbineChallenges(),
  ])
  const qsb = await getQsbChallenges()
  const ibex = await getIbexChallenges()
  const stwoEthereum = await getStwoEthereumChallenges()
  const entries = await loadShowcaseEntries(proofs)
  return [
    ...provingMissions(entries),
    ...stwoEthereum.map(stwoEthereumMission),
    ...circuits.map(circuitMission),
    ...qsb.map(qsbMission),
    ...turbines.map(turbineMission),
    ...ibex.map(ibexMission),
  ]
}
