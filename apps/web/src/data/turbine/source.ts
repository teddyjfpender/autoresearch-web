import { cache } from "react"

import raw from "../content/turbine/axial-turbine.json"

/** One submitted turbine: its full design as proposed, and what the evaluator recorded. */
export interface TurbineEntry {
  id: string
  title: string
  /** admitted: passed every screen and has a score; not_admitted: evaluated and failed; unscored: proposed only. */
  status: "admitted" | "not_admitted" | "unscored"
  /** The evaluator's reason code for a design that was not admitted. */
  reason: string | null
  track: string | null
  parent: string | null
  submittedAt: string | null
  /** Modeled net DC energy per year, kWh. Higher is better. */
  annualKwh: number | null
  runnerMassKg: number | null
  maxStressPa: number | null
  minClearanceM: number | null
  comparison: {
    incumbent_kwh: number
    candidate_kwh: number
    improvement_percent: number
  } | null
  rpm: { min: number; max: number } | null
  /** The design exactly as proposed (schema 1 or 2); drawn to scale by the turbine figure. */
  design: unknown
}

export interface TurbineChallenge {
  kind: "turbine"
  slug: string
  name: string
  group: string
  status: "live" | "staging" | "closed"
  headline: string
  summary: string
  repositoryCommit: string
  targetKwh: number
  resourceKwh: number | null
  designs: TurbineEntry[]
}

const AXIAL: TurbineChallenge = {
  kind: "turbine",
  slug: "axial-turbine",
  name: "Axial turbine",
  group: "Hydro",
  status: "staging",
  headline: "The most net DC energy a year from a small axial water turbine in a fixed pipe.",
  summary:
    "A 203.2 mm pipe and 6 m of gross head hold about 12,190 kWh of water power a year. Designs propose the whole machine (runner, guide rows, hub and duct) and a control policy; a CFD and structural evaluator scores the modeled net DC energy. Higher is better.",
  repositoryCommit: raw.repositoryCommit,
  targetKwh: raw.targetKwh,
  resourceKwh: raw.resourceKwh,
  designs: raw.designs as TurbineEntry[],
}

export const getTurbineChallenges = cache((): Promise<TurbineChallenge[]> =>
  Promise.resolve([AXIAL]),
)

export const getTurbineChallenge = cache(
  async (slug: string): Promise<TurbineChallenge | null> =>
    (await getTurbineChallenges()).find((item) => item.slug === slug) ?? null,
)

/** The admitted design with the most energy, the mission's record. */
export function turbineRecord(challenge: TurbineChallenge): TurbineEntry | null {
  return (
    challenge.designs
      .filter((item) => item.status === "admitted" && item.annualKwh !== null)
      .toSorted((a, b) => (b.annualKwh ?? 0) - (a.annualKwh ?? 0))[0] ?? null
  )
}

/** Plain words for the evaluator's reason codes. */
export function turbineReason(code: string | null): string {
  if (code === null) return "Not admitted"
  if (code.includes("mesh")) return "Blade mesh did not resolve"
  if (code.includes("wake")) return "Wake sampling did not resolve"
  if (code.includes("timeout")) return "Flow solve timed out"
  if (code.includes("mass")) return "Failed the parts-mass screen"
  return code.includes("unresolved stage") || code.includes("CFD")
    ? "CFD did not converge"
    : "Not admitted"
}
