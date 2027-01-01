import { cache } from "react"

import raw from "../content/stwo-ethereum/board.json"

/** Where a ticket's time goes, in seconds. Only the reference basket publishes this split. */
export interface Stages {
  /** Guest execution on the CPU and the handoff of compact records to CUDA. */
  execution: number
  /** Everything else before proving: planning, setup and installation for this ticket. */
  admission: number
  /** GPU proving: native proofs, service shards, recursive leaves, folds and the root. */
  proving: number
  /** Root publication and timing residuals. */
  publication: number
}

export interface BlockRun {
  block: number
  /** Seconds: ticket to root, or warm proving for a `warm` round. The first of `trials`. */
  total: number | null
  /** Every timing of this block on this build, the basket's own first. Most have one. */
  trials: number[]
  status: "accepted" | "refused"
  /** Why a block produced no root. */
  note?: string | null
  /** First request after installation, when reported apart from the warm one. */
  first?: number | null
  /** Cold installation, timed apart from proving. */
  install?: number | null
  /** Fresh independent CPU verification (not part of the score). */
  verify?: number | null
  stages?: Stages
  build?: string
  guestSteps?: number
  shards?: number
  leaves?: number
  folds?: number
  rootBytes?: number
  peakMiB?: number
  /** The card that proved it, when each card proves its own blocks. */
  card?: number
  /** Everything before proving, guest included, where only that much of the split was recorded. */
  admission?: number
  /** Seconds of GPU proving on each card, for a proof split across cards. They overlap. */
  gpuSpans?: number[]
}

/** A 95% bootstrap interval: see `StwoEthereumChallenge.statistics` for how it was drawn. */
export interface Interval {
  low: number
  high: number
}

/** The paired change against the best verified run before it on the same hardware. */
export interface Versus {
  /** The id of that run. */
  round: string
  /** How many blocks were paired, and on how many this run was faster. */
  blocks: number
  faster: number
  /** Negative is faster. */
  seconds: Interval & { value: number }
  percent: Interval & { value: number }
}

/**
 * `ticket`: from an unseen block ticket to an accepted recursive root, admission included, as the
 * challenge scores it. `warm`: proving through the root on a service already installed for the
 * block; the cold installation is excluded.
 */
export type Boundary = "ticket" | "warm"

export interface Author {
  login: string
  avatarUrl: string
}

export interface Label {
  name: string
  /** Hex without the #, as GitHub stores it. */
  color: string
  description: string
}

/** One PR (or the maintainer's reference commit). It can carry several measured runs. */
export interface Submission {
  id: string
  kind: "pr" | "commit"
  number: number | null
  title: string
  /** Null while the challenge repository is private: only links a visitor can open are kept. */
  url: string | null
  createdAt: string
  /** A PR's state on GitHub; the maintainers' reference commit is already merged. */
  state: "open" | "merged" | "closed"
  labels: Label[]
  /** The challenge-repository commit this snapshot was read at. */
  head: string
  /** The Stwo-Zig commit the PR's patch applies to, when it is not the starter pin. */
  engineBase: string | null
}

export interface Round {
  id: string
  date: string
  label: string
  change: string
  /** A hardware class. Classes are scored apart and never share a line. */
  hardware: string
  /** With two cards: a block on each, or one proof split across both. */
  mode: "block-per-card" | "proof-across-cards" | null
  /** Public pull requests the record names. */
  links: { label: string; url: string }[]
  /** GitHub authors of the PR or commit that reported the round. */
  authors: Author[]
  boundary: Boundary
  /** Seconds from the first ticket to the last root, when recorded. Not 15 times the mean when cards work side by side. */
  wall: number | null
  /** The record marks its own timing as diagnostic, not qualified. */
  diagnostic: boolean
  mean: number
  /** Across the 15 blocks. It says nothing about run-to-run noise. */
  interval: Interval
  versus: Versus | null
  /** The submission (PR or commit) that reported this run. */
  submission: string
  /** When the run was first reported: used for ordering. */
  recordedAt: string
  blocks: BlockRun[]
}

/** A run that did not complete the basket. It is never a score. */
export interface PartialRun {
  id: string
  hardware: string
  label: string
  change: string
  recordedAt: string
  authors: Author[]
  blocks: {
    block: number
    total: number | null
    /** `unchecked`: it has a root that the receiver had not checked when it was recorded. */
    status: "accepted" | "unchecked" | "failed"
    why?: "memory" | "busy"
    verify?: number
    admission?: number
  }[]
  /** Over its accepted blocks only. */
  versus: Versus | null
}

export interface EthBlock {
  block: number
  transactions: number
  gasUsed: number
  bytes: number
  /** RV64 guest steps in the reference basket: the work the block makes the prover do. */
  guestSteps: number
}

export interface StwoEthereumChallenge {
  kind: "stwo-ethereum"
  slug: string
  name: string
  status: "live" | "staging" | "closed"
  headline: string
  summary: string
  repo: string
  source: {
    challenge: string
    /** False: a signed-out visitor cannot open the repository, so never link to it. */
    repoPublic: boolean
    commit: string
    upstream: string
    starterCommit: string
    metric: string
  }
  statistics: { label: string; method: string; level: number; resamples: number; seed: number }
  /** The lead class, in words. */
  hardware: string
  classes: { id: string; gpu: string; count: number }[]
  /** The challenge repository's track labels. */
  tracks: Label[]
  submissions: Submission[]
  blocks: EthBlock[]
  /** Every complete basket on every hardware class, oldest first. Use `roundsOn` to compare. */
  rounds: Round[]
  partial: PartialRun[]
}

/** One RTX PRO 6000: the class with the reference, and the one the mission leads with. */
export const LEAD_HARDWARE = "1x-pro6000"

const ETH: StwoEthereumChallenge = {
  kind: "stwo-ethereum",
  slug: "stwo-ethereum",
  name: "Ethereum block proving",
  status: "live",
  headline:
    "How fast can Stwo prove a real Ethereum block, from ticket to recursive root, on one GPU?",
  summary:
    "Fifteen mainnet blocks, proven end to end with Stwo RV64: guest execution, admission, native proofs and recursion to one root that an independent CPU receiver accepts. The score is the mean time from ticket to root.",
  repo: raw.source.challenge,
  source: raw.source,
  statistics: raw.statistics,
  hardware: raw.hardware,
  classes: raw.classes,
  tracks: raw.tracks,
  submissions: raw.submissions as Submission[],
  blocks: raw.blocks,
  rounds: raw.rounds as Round[],
  partial: raw.partial as PartialRun[],
}

export const getStwoEthereumChallenges = cache((): Promise<StwoEthereumChallenge[]> =>
  Promise.resolve([ETH]),
)

export const getStwoEthereumChallenge = cache(
  async (slug: string): Promise<StwoEthereumChallenge | null> =>
    (await getStwoEthereumChallenges()).find((c) => c.slug === slug) ?? null,
)

export const BASKET_SIZE = 15

const avg = (values: readonly number[]) =>
  values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length

export function accepted(round: Round): (BlockRun & { total: number })[] {
  return round.blocks.filter(
    (b): b is BlockRun & { total: number } => b.status === "accepted" && b.total !== null,
  )
}

/** The complete baskets of one hardware class, oldest first. */
export function roundsOn(challenge: StwoEthereumChallenge, hardware = LEAD_HARDWARE): Round[] {
  return challenge.rounds.filter((r) => r.hardware === hardware)
}

/** Blocks timed more than once on one build: the only run-to-run noise there is to show. */
export function repeated(round: Round): (BlockRun & { total: number })[] {
  return accepted(round).filter((b) => b.trials.length > 1)
}

/** A round that scores: every block accepted, timed from ticket to root. */
export function isScored(round: Round): boolean {
  return round.boundary === "ticket" && accepted(round).length === BASKET_SIZE
}

/** The challenge metric: arithmetic mean of the 15 ticket-to-root times. */
export function score(round: Round): number | null {
  return isScored(round) ? avg(accepted(round).map((b) => b.total)) : null
}

export function meanVerify(round: Round): number | null {
  const values = accepted(round).flatMap((b) => (b.verify == null ? [] : [b.verify]))
  return values.length === accepted(round).length ? avg(values) : null
}

/** Mean of each stage across the round's blocks, when every block carries the split. */
export function stageMeans(round: Round): Stages | null {
  const blocks = accepted(round)
  if (blocks.length === 0 || blocks.some((b) => b.stages === undefined)) return null
  const pick = (key: keyof Stages) => avg(blocks.map((b) => b.stages?.[key] ?? 0)) ?? 0
  return {
    execution: pick("execution"),
    admission: pick("admission"),
    proving: pick("proving"),
    publication: pick("publication"),
  }
}

/** Only merged work counts. Anything else is the submitter's own measurement. */
export const isVerified = (submission: Submission) => submission.state === "merged"

/** Scored rounds from verified submissions, fastest first. Unmerged PRs never set the record. */
export function leaderboard(challenge: StwoEthereumChallenge, hardware = LEAD_HARDWARE): Round[] {
  const verified = new Set(challenge.submissions.filter(isVerified).map((s) => s.id))
  return roundsOn(challenge, hardware)
    .filter((r) => verified.has(r.submission) && isScored(r))
    .toSorted((a, b) => a.mean - b.mean)
}

export const STAGES: { key: keyof Stages; label: string; color: string; hint: string }[] = [
  {
    key: "execution",
    label: "Execution",
    color: "var(--ar-series-1)",
    hint: "Guest execution on the CPU and handoff of compact records to CUDA",
  },
  {
    key: "admission",
    label: "Admission",
    color: "var(--ar-series-2)",
    hint: "Planning, setup and installation for this ticket, from zero preinstalled blocks",
  },
  {
    key: "proving",
    label: "Proving",
    color: "var(--ar-series-3)",
    hint: "GPU proving: native proofs, service shards, recursive leaves, folds and the root",
  },
  {
    key: "publication",
    label: "Publication",
    color: "var(--ar-series-4)",
    hint: "Root publication and timing residuals",
  },
]

export const formatBlock = (block: number) => block.toLocaleString("en-US")

export interface SubmissionResult {
  submission: Submission
  /** Its runs, oldest first. */
  runs: Round[]
  /** The latest complete run: what the PR currently submits. */
  head: Round
  authors: Author[]
}

/** Complete runs grouped by the PR or commit that reported them, oldest submission first. */
export function submissionResults(
  challenge: StwoEthereumChallenge,
  hardware = LEAD_HARDWARE,
): SubmissionResult[] {
  return challenge.submissions
    .flatMap((submission): SubmissionResult[] => {
      const runs = roundsOn(challenge, hardware)
        .filter((r) => r.submission === submission.id && isScored(r))
        .toSorted((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      const head = runs.at(-1)
      if (head === undefined) return []
      const seen = new Map(runs.flatMap((r) => r.authors).map((a) => [a.login, a]))
      return [{ submission, runs, head, authors: [...seen.values()] }]
    })
    .toSorted((a, b) => a.submission.createdAt.localeCompare(b.submission.createdAt))
}

/** "PR #6", "Reference" or "Commit 0801db2": how a submission is named in short. */
export function submissionName(s: Submission): string {
  if (s.kind === "pr" && s.number !== null) return `PR #${String(s.number)}`
  return s.labels.some((label) => label.name === "reference")
    ? "Reference"
    : `Commit ${s.head.slice(0, 7)}`
}
