import type { QsbBoard, QsbDesign, QsbDesignSpec } from "./source"

/**
 * Builds the QSB board from qsb-research's files, as the challenge's own leaderboard.py does:
 * only accepted runs under the current judge manifest are ranked, one entry per distinct design
 * (its deep run preferred, then the earliest), and the frontier is the deep-verified designs no
 * other deep-verified design dominates over (sats, 2nd-preimage bits).
 *
 * Runs under an archived release (challenge/judge/releases/<name>/MANIFEST.sha256) are kept as
 * history: shown with their judge's name, never ranked, and dropped once the same design has a
 * run under the current judge. scripts/import-qsb.py builds the bundled fallback the same way.
 */

export const RUNS_DIR = "challenge/leaderboard/runs/"
const BITS_AT = [85, 90, 100, 110, 116, 120, 128] as const
const REF_SATS = 250_000
const REF_BITS = 80

/** A run file in challenge/leaderboard/runs, as far as the board reads it. */
interface Run {
  verdict?: string
  manifest_digest?: string
  mode?: string
  seconds?: number
  submission: string
  design: QsbDesignSpec
  design_sha256?: string
  score: QsbDesign["score"]
  proof?: QsbDesign["proof"]
  diagnostics?: QsbDesign["diagnostics"]
  gates: {
    cost: QsbDesign["cost"]
    static?: Partial<Record<"ops" | "bytes" | "test_bytes" | "max_stack", number>>
    security?: { P?: number; E?: number[]; S?: number[] }
    audit?: { seeds?: number; runs?: number; honest_space?: { samples?: number } }
    consensus?: { vectors?: number; core?: string; lean_builder?: string }
  }
}

interface Constants {
  version?: string
  fee_sat_per_vbyte: number
  gpu_sats_per_hour: number
  tx_overhead_vbytes: number
  admissible: Record<string, number | string>
  min_expected_solutions_per_round: number
}

export interface RepoReader {
  /** Every file path at the snapshot. */
  paths: readonly string[]
  read: (path: string) => Promise<string>
  /** First 16 hex digits of the SHA-256 of a file's bytes. */
  digest: (path: string) => Promise<string>
}

const base = (path: string) => path.slice(path.lastIndexOf("/") + 1)

/** "20260926T092150Z_front_90b_19_deep.json" -> "2026-09-26T09:21:50Z". */
function stamp(name: string): string {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/.exec(base(name))
  return m === null ? "" : `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`
}

/** JSON with sorted keys, so equal designs compare equal. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`
  if (value !== null && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(",")}}`
  return JSON.stringify(value)
}

type Point = [name: string, run: Run]

const vec = (r: Run): [number, number] => [r.score.sats, -r.score.preimage_bits]

function dominates(a: Point, b: Point): boolean {
  const [va, vb] = [vec(a[1]), vec(b[1])]
  return va[0] > vb[0] || va[1] > vb[1] ? false : va[0] !== vb[0] || va[1] !== vb[1] || a[0] < b[0]
}

function hypervolume(front: readonly Point[]): number {
  const pts = front
    .map(([, r]) => [r.score.preimage_bits, r.score.sats] as const)
    .toSorted((a, b) => (b[0] === a[0] ? b[1] - a[1] : b[0] - a[0]))
  let hv = 0
  let best = REF_SATS
  for (const [i, [bits, sats]] of pts.entries()) {
    best = Math.min(best, sats)
    const next = pts[i + 1]?.[0] ?? REF_BITS
    if (bits > REF_BITS && best < REF_SATS)
      hv += (Math.min(bits, 200) - Math.max(next, REF_BITS)) * (REF_SATS - best)
  }
  return hv
}

/** One entry per design: its deep run if it has one, else the earliest. */
function byDesign(runs: readonly Point[]): Point[] {
  const out = new Map<string, Point>()
  for (const point of runs) {
    const key = canonical(point[1].design)
    const cur = out.get(key)
    if (cur === undefined || (point[1].mode === "deep" && cur[1].mode !== "deep"))
      out.set(key, point)
  }
  return [...out.values()]
}

function entry(name: string, r: Run, kind: QsbDesign["kind"], judge: string, current: boolean) {
  const g = r.gates
  return {
    id: r.submission,
    kind,
    judge,
    current,
    file: base(name),
    at: stamp(name),
    mode: r.mode ?? null,
    seconds: r.seconds ?? null,
    design: r.design,
    designSha256: r.design_sha256 ?? null,
    score: r.score,
    proof: r.proof ?? null,
    cost: g.cost,
    static: {
      ops: g.static?.ops ?? null,
      bytes: g.static?.bytes ?? null,
      test_bytes: g.static?.test_bytes ?? null,
      max_stack: g.static?.max_stack ?? null,
    },
    security: { P: g.security?.P ?? null, E: g.security?.E ?? null, S: g.security?.S ?? null },
    audit: {
      seeds: g.audit?.seeds ?? null,
      runs: g.audit?.runs ?? null,
      honestSamples: g.audit?.honest_space?.samples ?? null,
    },
    consensus: {
      vectors: g.consensus?.vectors ?? null,
      core: g.consensus?.core ?? null,
      leanBuilder: g.consensus?.lean_builder ?? null,
    },
    diagnostics: r.diagnostics ?? null,
    frontier: false as boolean,
    dominatedBy: null as string | null,
  } satisfies QsbDesign
}

/** Paper Config A (recounted) on Layr's tuned kernels, from the GPU write-up's table. */
function configA(gpuReadme: string, improvements: string): QsbBoard["configA"] {
  const lines = gpuReadme.split("\n")
  const i = lines.findIndex((l) => l.startsWith("| Paper Config A") && l.split("|").length === 9)
  const line = lines[i]
  if (line === undefined) throw new Error("Config A row not found in gpu/README.md")
  const cells = line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim().replace(/^\*+|\*+$/g, ""))
  const shots = /2\^([\d.]+)/.exec(cells[2] ?? "")
  const out: QsbBoard["configA"] = {
    label: cells[0] ?? "",
    preimageBits: Number(cells[1]),
    honestShotsLog2: shots?.[1] === undefined ? null : Number(shots[1]),
    gpuHours: Number(cells[4]),
    source: `gpu/README.md:${String(i + 1)}`,
    note: cells[6] ?? "",
  }
  const row = improvements.split("\n").find((l) => l.startsWith("| paper Config A"))
  if (row !== undefined) {
    const c = row
      .replace(/^\||\|$/g, "")
      .split("|")
      .map((x) => x.trim())
    out.ops = Number(c[2])
    out.scriptBytes = c[3] ?? ""
  }
  return out
}

export async function buildBoard(
  repo: RepoReader,
  source: QsbBoard["source"],
): Promise<Omit<QsbBoard, "source"> & { source: QsbBoard["source"] }> {
  const digest = await repo.digest("challenge/judge/MANIFEST.sha256")
  const constants = JSON.parse(await repo.read("challenge/judge/constants.json")) as Constants
  const baselines = new Set(
    repo.paths
      .filter((p) => p.startsWith("challenge/baselines/") && p.endsWith("/design.json"))
      .map((p) => p.split("/")[2] ?? ""),
  )
  // Archived releases: manifest digest -> release name.
  const archived = new Map<string, string>()
  for (const p of repo.paths) {
    const m = /^challenge\/judge\/releases\/([^/]+)\/MANIFEST\.sha256$/.exec(p)
    if (m?.[1] !== undefined) archived.set(await repo.digest(p), m[1])
  }

  const names = repo.paths.filter((p) => p.startsWith(RUNS_DIR) && p.endsWith(".json")).toSorted()
  const allRuns: Point[] = await Promise.all(
    names.map(async (n): Promise<Point> => [base(n), JSON.parse(await repo.read(n)) as Run]),
  )
  const accepted = allRuns.filter(
    ([, r]) => r.verdict === "accepted" && (r as Partial<Run>).score !== undefined,
  )
  const current = accepted.filter(([, r]) => r.manifest_digest === digest)
  const archivedName = (r: Run) =>
    r.manifest_digest === undefined ? undefined : archived.get(r.manifest_digest)

  const pts = byDesign(current)
  const deep = pts.filter(([, r]) => r.mode === "deep")
  const front = new Set(
    deep.filter((p) => !deep.some((o) => o !== p && dominates(o, p))).map((p) => p[0]),
  )
  const kindOf = (r: Run): QsbDesign["kind"] =>
    baselines.has(r.submission) ? "baseline" : "submission"

  const judgeName = constants.version ?? "current judge"
  const designs: QsbDesign[] = pts
    .toSorted((a, b) =>
      a[1].score.sats === b[1].score.sats
        ? a[0] < b[0]
          ? -1
          : 1
        : a[1].score.sats - b[1].score.sats,
    )
    .map(([name, r]) => {
      const e = entry(name, r, kindOf(r), judgeName, true)
      e.frontier = front.has(name)
      const doms = deep.filter((o) => o[0] !== name && dominates(o, [name, r]))
      const best = doms.toSorted((a, b) => a[1].score.sats - b[1].score.sats)[0]
      e.dominatedBy = best === undefined ? null : best[1].submission
      return e
    })

  // History: the latest archived release's runs, for designs the current judge hasn't re-run.
  const seenIds = new Set(designs.map((d) => d.id))
  const seenKeys = new Set(pts.map(([, r]) => canonical(r.design)))
  const historyRuns = accepted.filter(
    ([, r]) => archivedName(r) !== undefined && r.manifest_digest !== digest,
  )
  const history = byDesign(historyRuns)
    .filter(([, r]) => !seenIds.has(r.submission) && !seenKeys.has(canonical(r.design)))
    .toSorted((a, b) => a[1].score.sats - b[1].score.sats)
    .map(([name, r]) => entry(name, r, kindOf(r), archivedName(r) ?? "", false))

  const cheapest = BITS_AT.map((bits) => {
    const ok = deep.filter(([, r]) => r.score.preimage_bits >= bits)
    const best = ok.toSorted((a, b) => a[1].score.sats - b[1].score.sats)[0]
    return { bits, id: best === undefined ? null : best[1].submission }
  })

  const redteam = JSON.parse(await repo.read("challenge/tests/redteam_results.json")) as {
    ok?: boolean
  }[]
  const [gpuReadme, improvements] = await Promise.all([
    repo.read("gpu/README.md"),
    repo.read("QSB_IMPROVEMENTS.md"),
  ])

  return {
    source,
    judge: {
      name: judgeName,
      digest,
      feeSatPerVbyte: constants.fee_sat_per_vbyte,
      gpuSatsPerHour: constants.gpu_sats_per_hour,
      txOverheadVbytes: constants.tx_overhead_vbytes,
      admissible: {
        min_preimage_bits: Number(constants.admissible["min_preimage_bits"]),
        min_quantum_bits: Number(constants.admissible["min_quantum_bits"]),
        min_collision_bits: Number(constants.admissible["min_collision_bits"]),
      },
      minExpectedSolutions: constants.min_expected_solutions_per_round,
    },
    runs: {
      total: allRuns.length,
      current: current.length,
      deep: current.filter(([, r]) => r.mode === "deep").length,
      designs: pts.length,
      deepDesigns: deep.length,
      submissions: new Set(allRuns.map(([, r]) => r.submission).filter((s) => !baselines.has(s)))
        .size,
      history: history.length,
    },
    redteam: { cases: redteam.length, ok: redteam.filter((c) => c.ok === true).length },
    hypervolume: hypervolume(deep.filter((p) => front.has(p[0]))),
    cheapest,
    configA: configA(gpuReadme, improvements),
    designs: [...designs, ...history],
  }
}
