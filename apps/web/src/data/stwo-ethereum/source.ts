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
  /** Seconds: ticket to root, or warm proving for a `warm` round. Mean of `trials`. */
  total: number | null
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
  rootSha?: string
  peakMiB?: number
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
  url: string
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
  source: string
  /** GitHub authors of the PR or commit that reported the round. */
  authors: Author[]
  commit: string | null
  boundary: Boundary
  /** The submission (PR or commit) that reported this run. */
  submission: string
  /** When the run was first reported: used for ordering. */
  recordedAt: string
  blocks: BlockRun[]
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
    commit: string
    upstream: string
    starterCommit: string
    metric: string
  }
  hardware: string
  classes: { id: string; gpu: string; count: number }[]
  /** The challenge repository's track labels. */
  tracks: Label[]
  submissions: Submission[]
  blocks: EthBlock[]
  rounds: Round[]
}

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
  hardware: raw.hardware,
  classes: raw.classes,
  tracks: raw.tracks,
  submissions: raw.submissions as Submission[],
  blocks: raw.blocks,
  rounds: raw.rounds as Round[],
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

/** A round that scores: every block accepted, timed from ticket to root. */
export function isScored(round: Round): boolean {
  return round.boundary === "ticket" && accepted(round).length === BASKET_SIZE
}

/** The challenge metric: arithmetic mean of the 15 ticket-to-root times. */
export function score(round: Round): number | null {
  return isScored(round) ? avg(accepted(round).map((b) => b.total)) : null
}

/** Mean over whatever blocks the round accepted (its own coverage). */
export function coveredMean(round: Round): number | null {
  return avg(accepted(round).map((b) => b.total))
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
export function leaderboard(challenge: StwoEthereumChallenge): (Round & { mean: number })[] {
  const verified = new Set(challenge.submissions.filter(isVerified).map((s) => s.id))
  return challenge.rounds
    .filter((r) => verified.has(r.submission))
    .flatMap((r) => {
      const mean = score(r)
      return mean === null ? [] : [{ ...r, mean }]
    })
    .toSorted((a, b) => a.mean - b.mean)
}

/** Blocks every round accepted: the one set on which all rounds can be compared. */
export function commonBlocks(rounds: readonly Round[]): number[] {
  const sets = rounds.map((r) => new Set(accepted(r).map((b) => b.block)))
  const [first, ...rest] = sets
  return first === undefined
    ? []
    : [...first].filter((block) => rest.every((s) => s.has(block))).toSorted((a, b) => a - b)
}

export function meanOn(round: Round, blocks: readonly number[]): number | null {
  const set = new Set(blocks)
  return avg(
    accepted(round)
      .filter((b) => set.has(b.block))
      .map((b) => b.total),
  )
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

export interface Speedup {
  /** Previous round's time over this round's, on the blocks both accepted: above 1 is faster. */
  ratio: number
  /** How many blocks the comparison is over. */
  shared: number
  previous: Round
}

/**
 * Each round against the one submitted before it, on the blocks both accepted. Null for the first
 * round, and where the clocks differ (warm proving against ticket to root), since those numbers
 * measure different things.
 */
export function speedupVsPrevious(rounds: readonly Round[]): Map<string, Speedup | null> {
  const out = new Map<string, Speedup | null>()
  for (const [i, round] of rounds.entries()) {
    const previous = i === 0 ? undefined : rounds[i - 1]
    if (previous?.boundary !== round.boundary) {
      out.set(round.id, null)
      continue
    }
    const shared = commonBlocks([previous, round])
    const before = meanOn(previous, shared)
    const after = meanOn(round, shared)
    out.set(
      round.id,
      before === null || after === null || after === 0
        ? null
        : { ratio: before / after, shared: shared.length, previous },
    )
  }
  return out
}

export interface SubmissionResult {
  submission: Submission
  /** Its runs, oldest first. */
  runs: Round[]
  /** The latest complete run: what the PR currently submits. */
  head: Round & { mean: number }
  authors: Author[]
}

/** Complete runs grouped by the PR or commit that reported them, oldest submission first. */
export function submissionResults(challenge: StwoEthereumChallenge): SubmissionResult[] {
  return challenge.submissions
    .flatMap((submission): SubmissionResult[] => {
      const runs = challenge.rounds
        .filter((r) => r.submission === submission.id && isScored(r))
        .toSorted((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      const last = runs.at(-1)
      const mean = last === undefined ? null : score(last)
      if (last === undefined || mean === null) return []
      const seen = new Map(runs.flatMap((r) => r.authors).map((a) => [a.login, a]))
      return [{ submission, runs, head: { ...last, mean }, authors: [...seen.values()] }]
    })
    .toSorted((a, b) => a.submission.createdAt.localeCompare(b.submission.createdAt))
}

/** "PR #6" or "Reference": how a submission is named in short. */
export function submissionName(s: Submission): string {
  return s.kind === "pr" && s.number !== null ? `PR #${String(s.number)}` : "Reference"
}
