import raw from "../content/qsb/board.json"

/** A submission: one design.json in the fixed design language (schema qsb-design-v2). */
export interface QsbDesignSpec {
  schema: string
  /** sha256, sha1 or rmd (RIPEMD-160). */
  hash: string
  /** Dummies and HORS commitments per round. */
  n: number
  /** Nonce-signature pool size. */
  k: number
  pool_deep: boolean
  force_comp: boolean
  chain_pin: number
  sign_j: boolean
  sign_lvl: boolean
  rounds: { t: number; b: number; k: number; chain: number }[]
}

/**
 * One distinct design: its deep run when it has one. `current` designs are judged by the current
 * judge and ranked; the rest are history from an archived judge release, shown but never ranked.
 */
export interface QsbDesign {
  id: string
  /** baseline: one of the hand-built tiers in challenge/baselines. */
  kind: "baseline" | "submission"
  /** The judge release that scored this run, e.g. qsb-judge-3. */
  judge: string
  current: boolean
  file: string
  at: string
  mode: string | null
  seconds: number | null
  design: QsbDesignSpec
  designSha256: string | null
  score: {
    /** Total cost of an honest spend: fees plus GPU time, at the judge's frozen prices. */
    sats: number
    /** 2nd-preimage security: the primary security axis. */
    preimage_bits: number
    quantum_bits: number
    collision_bits: number
    /** proven (a Lean theorem covers the family) or audited. */
    bits_confidence: string
  }
  proof: { label: string; theorem: string | null; note: string | null } | null
  cost: {
    gpu_hours_rtx4090: number
    stage_rates: number[]
    script_bytes: number
    scriptsig_bytes: number
    total_vbytes: number
    /** Judge 3 and later: the projection from measured stage medians (scored hours are conservative). */
    gpu_hours_measured_projection?: number
  }
  static: {
    ops: number | null
    bytes: number | null
    test_bytes: number | null
    max_stack: number | null
  }
  security: { P: number | null; E: number[] | null; S: number[] | null }
  audit: { seeds: number | null; runs: number | null; honestSamples: number | null }
  consensus: { vectors: number | null; core: string | null; leanBuilder: string | null }
  diagnostics: {
    headroom?: Record<string, number>
    cost_split?: { fee_sats: number; gpu_sats: number; fee_share: number }
    sats_at_other_fee_rates?: Record<string, number>
  } | null
  /** Deep-verified and dominated by no other deep-verified design over (sats, bits). */
  frontier: boolean
  /** The cheapest deep-verified design that dominates this one. */
  dominatedBy: string | null
}

/** A security level a visitor can pick: the cheapest deep-verified design with at least `bits`. */
export interface QsbTier {
  id: string
  name: string
  bits: number
  why: string
}

export const TIERS: QsbTier[] = [
  {
    id: "90",
    name: "90 bits",
    bits: 90,
    why: "Security is the work a forger needs to redirect your spend: 90 bits means about 2⁹⁰ hash tries. At this level a two-stage script is enough, and most of the cost is the on-chain fee for that script; the rest is a few hours of GPU search to find the spend.",
  },
  {
    id: "116",
    name: "116.3 bits",
    // Exactly the original paper's Config A (as recounted), so the comparison is like for like.
    bits: 116.3,
    why: "Security is the work a forger needs to redirect your spend: 116 bits means about 2¹¹⁶ hash tries, the level of the original QSB paper. Reaching it takes a third stage, which makes the spend about three times larger, so nothing judged sits between the two-stage and three-stage designs yet.",
  },
  {
    id: "120",
    name: "120 bits",
    bits: 120,
    why: "Security is the work a forger needs to redirect your spend: 120 bits means about 2¹²⁰ hash tries. Three-stage designs with a longer last round get here; none reaches 128 bits yet.",
  },
]

/** The judged board, as built from qsb-research (build.ts, or scripts/import-qsb.py for the fallback). */
export interface QsbBoard {
  source: {
    repo: string
    ref: string
    commit: string
    originCommit: string | null
    published: boolean
  }
  judge: {
    name: string
    digest: string
    feeSatPerVbyte: number
    gpuSatsPerHour: number
    txOverheadVbytes: number
    admissible: { min_preimage_bits: number; min_quantum_bits: number; min_collision_bits: number }
    minExpectedSolutions: number
  }
  runs: {
    total: number
    current: number
    deep: number
    designs: number
    deepDesigns: number
    submissions: number
    /** Designs shown from an archived judge release, not yet re-run under the current one. */
    history: number
  }
  redteam: { cases: number; ok: number }
  hypervolume: number
  cheapest: { bits: number; id: string | null }[]
  configA: {
    label: string
    preimageBits: number
    honestShotsLog2: number | null
    gpuHours: number
    source: string
    note: string
    ops?: number
    scriptBytes?: string
  }
  designs: QsbDesign[]
}

export interface QsbChallenge extends QsbBoard {
  kind: "qsb"
  slug: string
  name: string
  group: string
  status: "live" | "staging" | "closed"
  headline: string
  summary: string
  repo: string
}

/** The bundled snapshot, used when GitHub can't be read. */
export const fallbackBoard = raw as unknown as QsbBoard

export function makeChallenge(board: QsbBoard): QsbChallenge {
  return {
    ...board,
    kind: "qsb",
    slug: "qsb",
    name: "QSB",
    group: "Bitcoin",
    status: "staging",
    headline: "Cheaper quantum-safe Bitcoin spends, with no soft fork, at the same security.",
    summary:
      "Design a quantum-safe Bitcoin spend that costs less without losing security. A submission is one small design.json; the judge builds the script, computes and audits its security, checks it against Bitcoin Core and Lean, and prices the spend from measured RTX 4090 rates.",
    repo: "https://github.com/teddyjfpender/qsb-research",
  }
}

/**
 * The judge's GPU price: $0.69 per RTX 4090-hour at $100k/BTC, which is 690 sats an hour.
 * The same exchange rate turns any sats total into dollars.
 */
export const USD_PER_SAT = 0.69 / raw.judge.gpuSatsPerHour

/**
 * What the original Config A mainnet spend cost, from its runbook
 * (avihu-repo/config_a/MAINNET_RUNBOOK.md): 53,874 sats of fees paid on chain, plus "~$300-500"
 * of rented GPU search. The low end is what headline multiples are taken against.
 */
export const ORIGINAL_SPEND = {
  feeSats: 53_874,
  gpuUsd: [300, 500] as const,
  usd(): readonly [number, number] {
    const fees = this.feeSats * USD_PER_SAT
    return [fees + this.gpuUsd[0], fees + this.gpuUsd[1]]
  },
}

/** The cheapest deep-verified design under the current judge with at least `bits` of security. */
export function cheapestAt(designs: readonly QsbDesign[], bits: number): QsbDesign | null {
  return (
    designs
      .filter((d) => d.current && d.mode === "deep" && d.score.preimage_bits >= bits)
      .toSorted((a, b) => a.score.sats - b.score.sats)[0] ?? null
  )
}

const HASH: Record<string, string> = { sha256: "SHA-256", sha1: "SHA-1", rmd: "RIPEMD-160" }

export const hashLabel = (hash: string) => HASH[hash] ?? hash

/** Pinning plus one stage per round. */
export const stages = (spec: QsbDesignSpec) => spec.rounds.length + 1

/** "SHA-1 · n56 · pool 8 · 2-stage". */
export function designLabel(spec: QsbDesignSpec): string {
  return [
    hashLabel(spec.hash),
    `n${String(spec.n)}`,
    `pool ${String(spec.k)}`,
    `${String(stages(spec))}-stage`,
  ].join(" · ")
}

/** The rest of the configuration, in plain words: signing, chains and each round's selections. */
export function designDetail(spec: QsbDesignSpec): string {
  const signed =
    spec.sign_j && spec.sign_lvl
      ? "signed j+level"
      : spec.sign_j
        ? "signed j"
        : spec.sign_lvl
          ? "signed level"
          : "unsigned"
  const rounds = spec.rounds
    .map(
      (r) =>
        `t${String(r.t)}${r.b > 0 ? `+${String(r.b)}` : ""} k${String(r.k)} m${String(r.chain)}`,
    )
    .join(" / ")
  return [
    signed,
    `pin chain ${String(spec.chain_pin)}`,
    spec.force_comp ? "compressed keys" : "all encodings",
    rounds,
  ].join(" · ")
}

/**
 * Reference designs: the tiers of the research write-up's security menu (SECURITY_MENU.md),
 * built by hand before the optimizer existed and judged like any submission. They are what the
 * submitted designs have to beat.
 */
export const referenceName = (id: string) =>
  `Security menu ${BASELINE_NAME[id] ?? id}, hand-built reference`

/** Reference designs by their tier names in SECURITY_MENU.md. */
export const BASELINE_NAME: Record<string, string> = {
  TS2: "Tier TS2",
  L_lean: "Tier L, fee-lean",
  A1_TS4_SHA1: "Tier A1, TS4 SHA-1",
  A_TS4: "Tier A, TS4",
  C_108: "Tier C",
  E_116: "Tier E, three-stage",
}
