import { cache } from "react"

import raw from "../content/ibex/board.json"

export type IbexTrack = "alu" | "multiplier" | "register_file" | "pipeline"

/** The legacy single-unit epoch; v2 screens new tracks against the combined v1 leader. */
export const V1_EPOCH = "ibex-small-rv32imc-v1"

export interface PPA {
  /** Mapped standard-cell area, kGE (Nangate45, pre-route). */
  areaKge: number | null
  /** OpenSTA critical-path proxy, ns. */
  delayNs: number | null
  /** Worst negative slack at the fixed clock, ns (positive means met). */
  slackNs: number | null
}

/** One harness run: a submission through formal proof, core build and paired synthesis. */
export interface IbexRun {
  track: IbexTrack
  id: string
  runId: string
  at: string
  architecture: string
  /** ranked-proxy, verified-unranked or rejected. */
  status: string
  /** In the append-only ledger (`challenge.py record`). */
  recorded: boolean
  error: string | null
  gates: { proof: string; build: string; synthesis: string; physical: string }
  proofKind: string | null
  baseline: PPA
  candidate: PPA
  /** Baseline area × delay over candidate area × delay; above 1 is better. */
  improvement: number | null
  clockNs: number | null
  timingClosed: boolean | null
  /** Contract epoch the run was judged under. */
  epoch: string
  /** What the run was synthesised next to: lowRISC Ibex (v1) or the combined leader (v2). */
  baselineName: string
}

/** Routed, extracted numbers for one design (µm², ns). */
export interface RoutedPoint {
  cellUm2: number | null
  coreUm2: number | null
  dieUm2: number | null
  setupNs: number | null
  holdNs: number | null
}

/**
 * A matched routed pair: baseline and candidate placed, routed and extracted under one comparison
 * fingerprint (same flow, clock and seed), each passing every timing, electrical, DRC and
 * equivalence check. Pairs from different fingerprints are separate comparisons.
 */
export interface RoutedPair {
  id: string
  title: string
  components: string[]
  baselineName: string
  periodNs: number
  seeds: number[]
  baseline: RoutedPoint
  candidate: RoutedPoint
}

/** One gate on a worst timing path, from the OpenSTA report. */
export interface PathGate {
  delay: number
  /** Arrival time at this gate's output, ns. */
  at: number
  pin: string
  cell: string
}

export interface TimingPath {
  from: string | null
  to: string | null
  arrivalNs: number | null
  /** The fixed output budget added to arrival to give the delay proxy. */
  externalNs: number | null
  gates: PathGate[]
}

export interface IbexChallenge {
  kind: "ibex"
  slug: string
  name: string
  group: string
  status: "live" | "staging" | "closed"
  headline: string
  summary: string
  repo: string | null
  source: { repo: string | null; commit: string | null; published: boolean; dirty: boolean }
  contract: {
    epoch: string
    upstream: { repository: string; commit: string; configuration: string }
    interface: Record<string, unknown>
    tracks: Partial<
      Record<IbexTrack, { verification: string; ranked: boolean; editable: string[] }>
    >
    synthesis: { cell_library: string; clock_constraint_ns: number; stage: string }
  }
  architectures: { id: string; track: IbexTrack; mechanism: string; parent: string | null }[]
  ledger: {
    id: string
    track: IbexTrack
    architecture: string
    status: string
    runId: string
    baselineKge: number | null
    candidateKge: number | null
    baselineNs: number | null
    candidateNs: number | null
    improvement: number | null
    at: string
  }[]
  runs: IbexRun[]
  submissions: Record<
    string,
    {
      track: IbexTrack
      id: string
      architecture: string | null
      parent: string | null
      title: string | null
      author: string | null
    }
  >
  /** Worst timing paths of the reference and the best candidate, from one run, per track. */
  criticalPaths: Partial<
    Record<
      IbexTrack,
      {
        runId: string
        candidateId: string
        reference: TimingPath | null
        candidate: TimingPath | null
      }
    >
  >
  physical: RoutedPair[]
}

const IBEX: IbexChallenge = {
  kind: "ibex",
  slug: "ibex",
  name: "Ibex",
  group: "Processor cores",
  status: "staging",
  headline:
    "A better RISC-V CPU core: less silicon and shorter paths, with behaviour proven unchanged.",
  summary:
    "Start from lowRISC's Ibex, a production 32-bit RISC-V core, and find implementations that cost less area and close timing with more room, without changing what it computes. Every candidate is proven equivalent before it is synthesised next to the reference.",
  repo: raw.source.repo,
  source: raw.source,
  contract: raw.contract,
  architectures: raw.architectures as unknown as IbexChallenge["architectures"],
  ledger: raw.ledger as IbexChallenge["ledger"],
  runs: raw.runs as IbexRun[],
  submissions: raw.submissions as IbexChallenge["submissions"],
  criticalPaths: raw.criticalPaths,
  physical: raw.physical,
}

/** Unpublished until SHOW_IBEX=true, while the challenge has no public repository. */
export const SHOW_IBEX =
  process.env["SHOW_IBEX"] === "true" || process.env.NODE_ENV !== "production"

export const getIbexChallenges = cache((): Promise<IbexChallenge[]> =>
  Promise.resolve(SHOW_IBEX ? [IBEX] : []),
)

export const getIbexChallenge = cache(
  async (slug: string): Promise<IbexChallenge | null> =>
    (await getIbexChallenges()).find((c) => c.slug === slug) ?? null,
)

export const TRACK_LABEL: Record<IbexTrack, string> = {
  alu: "ALU",
  multiplier: "Multiplier / divider",
  register_file: "Register file",
  pipeline: "Pipeline",
}

/**
 * The latest measured run per submission in a track: the one with paired synthesis if any,
 * else the latest. Baseline identity runs are the reference.
 */
export function latestRuns(runs: readonly IbexRun[], track: IbexTrack): IbexRun[] {
  const by = new Map<string, IbexRun>()
  for (const run of runs
    .filter((r) => r.track === track)
    .toSorted((a, b) => a.at.localeCompare(b.at))) {
    const cur = by.get(run.id)
    const measured = run.improvement !== null
    if (cur === undefined || measured || cur.improvement === null) by.set(run.id, run)
  }
  return [...by.values()]
}

/** Runs are only comparable when they synthesised the same reference: the same flow. */
const flowKey = (run: IbexRun) => `${String(run.baseline.areaKge)}|${String(run.baseline.delayNs)}`

/**
 * The designs one chart can honestly share: every measured run whose same-run reference matches
 * the best candidate's (else the latest reference), latest run per design. Runs under a different
 * flow are returned separately; their ratios stay valid, their absolute numbers do not compare.
 */
export function comparableSet(
  runs: readonly IbexRun[],
  track: IbexRun["track"],
): { reference: IbexRun | null; candidates: IbexRun[]; otherFlow: number } {
  const measured = runs
    .filter((r) => r.track === track && r.improvement !== null && r.baseline.areaKge !== null)
    .toSorted((a, b) => a.at.localeCompare(b.at))
  const best = measured
    .filter((r) => r.architecture !== "upstream-ibex")
    .toSorted((a, b) => (b.improvement ?? 0) - (a.improvement ?? 0))[0]
  const anchor = best ?? measured.at(-1)
  if (anchor === undefined) return { reference: null, candidates: [], otherFlow: 0 }
  const key = flowKey(anchor)
  const inFlow = measured.filter((r) => flowKey(r) === key)
  const latest = new Map<string, IbexRun>()
  for (const r of inFlow) if (r.architecture !== "upstream-ibex") latest.set(r.id, r)
  const reference = inFlow.filter((r) => r.architecture === "upstream-ibex").at(-1) ?? anchor
  const otherIds = new Set(
    measured.filter((r) => flowKey(r) !== key).map((r) => `${r.id}@${r.runId}`),
  )
  return { reference, candidates: [...latest.values()], otherFlow: otherIds.size }
}

/**
 * The best area × delay improvement in a track, read within one synthesis flow (the flow of the
 * comparable set), so it agrees with the chart and the table.
 */
export function bestRun(runs: readonly IbexRun[], track: IbexTrack): IbexRun | null {
  return (
    comparableSet(runs, track)
      .candidates.filter((r) => r.status === "ranked-proxy" && r.improvement !== null)
      .toSorted((a, b) => (b.improvement ?? 0) - (a.improvement ?? 0))[0] ?? null
  )
}

/**
 * The best screened design in a v2 track: one paired whole-core synthesis against the combined
 * leader, proved first, not yet ranked.
 */
export function bestScreen(runs: readonly IbexRun[], track: IbexTrack): IbexRun | null {
  return (
    latestRuns(
      runs.filter((r) => r.epoch !== V1_EPOCH),
      track,
    )
      .filter((r) => r.improvement !== null)
      .toSorted((a, b) => (b.improvement ?? 0) - (a.improvement ?? 0))[0] ?? null
  )
}
