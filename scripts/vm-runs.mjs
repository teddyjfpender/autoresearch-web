/**
 * The recorded runs of the Cairo VM and the Blockifier, in C and in Blood. Nothing is timed here.
 *
 * src/data/content/vm/<station>.json is the kept copy: every run with its commit, where its result is
 * public, and every sample. Its names say what changed in the measured code, and `title` is the commit's own. `refresh` reads the samples again from those places. `racesOf` works out
 * what the page shows from the copy alone. To add a run, add its commit, name and source to the copy
 * and import again. Files of CI jobs are deleted after 90 days, and then the copy is what is left.
 */
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const REPOSITORY = "teddyjfpender/cairo-vm-c"
const VM4 = {
  name: "cairo-vm",
  version: "4.0.0",
  full: "starkware-libs/cairo-vm 4.0.0, from crates.io",
}
const VM3 = {
  name: "cairo-vm",
  version: "3.2.0",
  full: "starkware-libs/cairo-vm 3.2.0, from crates.io",
}
const BLOCKIFIER = {
  name: "Blockifier",
  version: "0.21.0-rc.1",
  full: "StarkWare's Blockifier 0.21.0-rc.1 with cairo-vm 3.2.0, from crates.io",
}

const CALLS = {
  arithmetic: "Integer arithmetic",
  dictionary: "Dictionary",
  transfer: "Token transfer",
  hashes: "Pedersen + Poseidon",
  signature: "Signature check",
}
const PROGRAMS = {
  sum: "Add a constant",
  fib: "Fibonacci",
  mul: "Multiply",
  recur: "Recursive function",
}
const SIGNED = {
  signed3: "3 transactions",
  signed128: "128 transactions",
  wide128: "128, many recipients",
  signed512: "512 transactions",
}
const REPLAYS = {
  "15627905-15627907": "3 mainnet blocks",
  "15630654-15630683": "30 mainnet blocks",
}
const WORKERS = {
  current: "1 worker",
  "workers-2": "2 workers",
  "workers-4": "4 workers",
  "workers-8": "8 workers",
}

const ARM = "Apple M5 Max, macOS, shared with other work"
const ALONE = "No public baseline was recorded."
const APPLE_C = "C: Apple clang 21 -O3 -mcpu=native -DCVM_USE_INT128"
const BLOOD = "Blood 0.0.25 --release --opt 3"
const RUST = "Rust 1.96.0 --release -Ctarget-cpu=native, the same program in every run"
const STACK =
  'make -C blood bench-stack BENCH="--rounds 3 --samples 6" (on the branch blood/combined-execution). That leaves out the block of 512 transactions: build/sign-block 512 > build/signed512.words, then python3 -B blood/stack/compare.py --corpus build/signed512.words --rounds 3 --samples 6'
const SIGNED_CLOCK = "One block on a fresh ledger, without loading classes or state roots."
const median = (values) => {
  const sorted = values.toSorted((a, b) => a - b)
  const half = sorted.length / 2
  return (sorted[Math.ceil(half) - 1] + sorted[Math.floor(half)]) / 2
}
const number = (value) => Number(value.toPrecision(5))

/**
 * What each series is. `scale` says how the page draws all its workloads at once: "speed" as times
 * as fast as the baseline, "share" as a part of the baseline, "plain" in its own unit where there is
 * no baseline. `paired` is the interval given to the ratio of the two sides, and `on` the machine in short.
 */
const SERIES = {
  vm: [
    {
      id: "c-time",
      by: "C",
      label: "Time",
      title: "Five contract calls, times as fast as StarkWare's Rust",
      all: "All five calls",
      each: "call",
      scale: "speed",
      unit: "µs",
      baseline: VM4,
      paired: "bootstrap",
      on: "AMD EPYC 9V74, shared",
      machine: "AMD EPYC 9V74 in every run, on a shared CI runner",
      build:
        "C: GCC 13.3 -O3 -flto=auto -march=x86-64-v3 -madx -DCVM_USE_INT128; Rust 1.100.0, x86-64-v3 with ADX, fat LTO",
      clock:
        "One whole contract call, in a new process after a warm-up. Setting up Rust's runner is left out.",
      note: () =>
        "The hashes show no clear change over the six runs. 16 runs on other CPUs are left out.",
      again: "make bench",
    },
    {
      id: "c-plain",
      by: "C",
      label: "Plain build",
      title: "The same calls, plain build, times as fast as StarkWare's Rust",
      all: "All five calls",
      each: "call",
      scale: "speed",
      unit: "µs",
      baseline: VM4,
      paired: "bootstrap",
      on: "AMD EPYC 9V74, shared",
      machine: "AMD EPYC 9V74 in every run, on a shared CI runner",
      build: "C: GCC 13.3 -O3 -flto=auto; Rust 1.100.0, no extra flags, fat LTO",
      clock: "The same calls, built without the chip's extra instructions.",
      note: () =>
        "This build is slower than Rust on Pedersen and Poseidon in every run. 16 runs on other CPUs are left out.",
      again: 'make bench BENCH="--build portable"',
    },
    {
      id: "c-instructions",
      by: "C",
      label: "Instructions",
      title: "Instructions of the same calls, share of StarkWare's Rust",
      all: "All five calls",
      each: "call",
      scale: "share",
      unit: "M",
      baseline: VM4,
      on: "Shared CI runners",
      machine: "Counted by Valgrind on shared CI runners",
      build:
        "C: GCC 13.3 -O3 -flto=auto -march=x86-64-v3 -madx -DCVM_USE_INT128; Rust 1.100.0, x86-64-v3 with ADX, fat LTO",
      clock: "Instructions of one whole call with its set-up, a count and not a time.",
      note: ({ runs }) =>
        `Rust was counted in the first ${String(runs.filter((run) => !run.carried).length)} runs, and its program is the same since.`,
      again: "python3 -B bench/public/count.py",
    },
    {
      id: "c-kinds",
      by: "C",
      label: "Block kinds",
      title: "Six kinds of made-up block in three sizes, time in ms",
      each: "block",
      snapshot: true,
      scale: "speed",
      unit: "ms",
      baseline: VM4,
      paired: "bootstrap",
      on: "Xeon Platinum 8573C, shared",
      machine: "Intel Xeon Platinum 8573C, shared, one pinned core",
      build: "C: GCC 14.2 -O3 -flto=2; Rust 1.101.0, release LTO",
      clock: "Execution only, one block after another. Loading Rust's classes is left out.",
      note: () => "The commit of the engine itself cannot be opened.",
      next: "Only one run so far. Timing these blocks on a newer commit would add the next.",
    },
    {
      id: "c-memory",
      by: "C",
      label: "Memory",
      title: "Peak memory of Starknet OS replays, share of StarkWare's Rust",
      all: "Both replays",
      each: "job",
      scale: "share",
      unit: "MiB",
      baseline: VM3,
      paired: "range",
      on: "Shared CI runners",
      machine: "Shared CI runner with 4 cores, a new one each time",
      build: "C: cc -O3 -DCVM_USE_INT128; Rust: cargo release build",
      clock: "Peak memory of a whole replay program (pull request 42, not merged).",
      note: (_, { loop }) => {
        const more = loop.filter(([ours, theirs]) => median(ours) > median(theirs) * 1.05)
        const [ours, theirs] = more[0].map((side) => median(side).toFixed(1))
        return `It was low from the start. In the bare VM loop C needs more: ${ours} MiB against ${theirs} in ${String(more.length)} of ${String(loop.length)} loops.`
      },
      again:
        'make -C snos fixtures, then ROUNDS=4 make -C snos benchmark CASES="15627905-15627907 15630654-15630683" (on the branch snos/mainnet-c)',
    },
    {
      id: "blood-time",
      by: "Blood",
      label: "Time",
      title: "Four small programs, ns per step",
      all: "All four programs",
      each: "program",
      scale: "plain",
      unit: "ns",
      peer: "C, same run",
      on: "Apple M5 Max, shared",
      machine: ARM,
      build: `${BLOOD}; ${APPLE_C}`,
      clock: "Running a million steps, a new process for each sample.",
      note: ({ runs }) => {
        const ratios = runs.flatMap((run) => run.times)
        const clear = ratios.filter(([, low]) => low > 1).length
        return `C changed between runs too. Blood was faster than C in ${String(clear)} of ${String(ratios.length)} comparisons, and the rest show no clear difference.`
      },
      again:
        'make -C blood bench BENCH="--steps 1000004 --json ../build/blood.json" (on the branch blood/combined-execution)',
      missing:
        "The public cairo-vm was never run beside the Blood VM. Build a small Rust driver on cairo-vm 4.0.0 from crates.io for these four programs, and run it in the same session as Blood and C.",
    },
    {
      id: "blood-memory",
      by: "Blood",
      label: "Memory",
      title: "Four small programs, peak memory in MiB",
      all: "All four programs",
      each: "program",
      scale: "plain",
      unit: "MiB",
      peer: "C, same run",
      on: "Apple M5 Max, shared",
      machine: ARM,
      build: `${BLOOD}; ${APPLE_C}`,
      clock: "Peak memory of the whole process, from the same runs as the time.",
      note: () => "It is flat over the five runs.",
      again:
        'make -C blood bench BENCH="--steps 1000004 --json ../build/blood.json" (on the branch blood/combined-execution)',
      missing:
        "The public cairo-vm was never run beside the Blood VM, so its memory is not known for these programs. The Rust driver that is missing for the time would give both.",
    },
  ],
  executor: [
    {
      id: "c-time",
      by: "C",
      label: "Time",
      title: "Four signed blocks, times as fast as StarkWare's Rust",
      all: "All four blocks",
      each: "block",
      scale: "speed",
      unit: "ms",
      baseline: BLOCKIFIER,
      paired: "recorded",
      on: "Apple M5 Max, shared",
      machine: ARM,
      build: `${APPLE_C}; ${RUST}`,
      clock: SIGNED_CLOCK,
      note: ({ runs }) => {
        const first = (side) =>
          median(runs.flatMap((run) => run.samples[0][side].filter((_, at) => at % 3 === 0)))
        return `Made-up blocks, and Rust builds fuller receipts. With 3 transactions C is slower in the first round of a process: ${first(0).toFixed(0)} ms against ${first(1).toFixed(0)}.`
      },
      again: STACK,
    },
    {
      id: "c-blocks",
      by: "C",
      label: "Real blocks",
      title: "100 mainnet blocks, time in ms",
      each: "block",
      snapshot: true,
      scale: "speed",
      unit: "ms",
      baseline: BLOCKIFIER,
      paired: "quartiles",
      total: true,
      on: "Xeon Platinum 8573C, shared",
      machine: "Intel Xeon Platinum 8573C, Linux, shared, one core",
      build:
        "C: GCC 14.2 -O3 -march=native -DCVM_USE_INT128 -DCVM_USE_SIMD; Rust 1.101.0, native, 16 codegen units. With historical fees and Cairo 0 checks",
      clock: "Seven passes of each block in memory, without loading classes.",
      note: ({ runs: [{ times }] }) =>
        `On single blocks Rust took ${Math.min(...times.map(([value]) => value)).toFixed(1)} to ${Math.max(...times.map(([value]) => value)).toFixed(1)} times as long. It builds fuller receipts. The allocator settings were not recorded, and they can slow Rust by up to 1.7 times.`,
      again: "blockifier/oracle/window.md has the commands. Build with --public.",
      next: "Only one run so far. Timing these blocks on a newer commit would add the next.",
    },
    {
      id: "c-memory",
      by: "C",
      label: "Memory",
      title: "200 mainnet blocks, peak memory in MiB",
      all: "Every number of workers",
      each: "number of workers",
      lead: true,
      scale: "plain",
      unit: "MiB",
      on: "Shared CI runner",
      machine: "Shared CI runner, Linux x86-64. Its CPU was not recorded",
      build:
        "GCC 13.3 -O3 -march=native -DCVM_USE_INT128 -DCVM_USE_MMAP, with MALLOC_ARENA_MAX=2, MALLOC_MMAP_THRESHOLD_=131072 and MALLOC_TRIM_THRESHOLD_=1048576",
      clock: "Peak memory of the process over the whole replay, reading the classes included.",
      note: () => "Four builds in one job. The executor and the VM both changed between them.",
      missing:
        "The memory of the public Blockifier was never recorded. Run its driver alone (paired.py --rust-baseline) on the same blocks and keep the peak of each process with os.wait4, then do the same for C and Blood.",
    },
    {
      id: "blood-time",
      by: "Blood",
      label: "Time",
      title: "Four signed blocks, times as fast as StarkWare's Rust",
      all: "All four blocks",
      each: "block",
      scale: "speed",
      unit: "ms",
      baseline: BLOCKIFIER,
      paired: "recorded",
      on: "Apple M5 Max, shared",
      machine: ARM,
      build: `${BLOOD}; ${RUST}`,
      clock: SIGNED_CLOCK,
      note: () =>
        "Made-up blocks, flat over the five runs. Blood supports much less than Blockifier, and Rust builds fuller receipts. In an earlier test on an AMD EPYC, C was faster than Blood on both blocks of 128.",
      again: STACK,
    },
    {
      id: "blood-blocks",
      by: "Blood",
      label: "Real blocks",
      title: "The same 100 mainnet blocks, time in ms",
      each: "block",
      snapshot: true,
      scale: "plain",
      unit: "ms",
      peer: "C, same run",
      total: true,
      on: "Apple M5 Max, shared",
      machine: ARM,
      build: `${BLOOD}; ${APPLE_C}`,
      clock: "First pass over each block with one worker, classes ready.",
      note: ({ runs: [{ ours, theirs, total }] }) => {
        const lower = ours.filter(([value], at) => value < theirs[at][0]).length
        return `Another machine than in the C view. Blood has the lower median on ${String(lower)} blocks, but C the lower total: ${total[1][0].toFixed(0)} against ${total[0][0].toFixed(0)} ms. C also led on repeated blocks and with 4 or 8 workers.`
      },
      next: "Only one run so far. Timing these blocks on a newer commit would add the next.",
      missing:
        "The public Blockifier was never timed beside Blood on real blocks. Run the same 100 blocks with the crates.io build as a third program.",
    },
    {
      id: "blood-memory",
      by: "Blood",
      label: "Memory",
      title: "100 mainnet blocks, peak memory in MiB",
      all: "Every number of workers",
      each: "number of workers",
      lead: true,
      scale: "plain",
      unit: "MiB",
      on: "Apple M5 Max, shared",
      machine: ARM,
      build: BLOOD,
      clock: "Peak memory of the whole process, from reading the blocks to writing the receipts.",
      note: (_, { earlier }) =>
        `An older Blood build took ${median(earlier).toFixed(0)} MiB with one worker in the same runs. That is not the baseline.`,
      missing:
        "The memory of the public Blockifier was never recorded. Run its driver alone (paired.py --rust-baseline) on the same blocks and keep the peak of each process with os.wait4, then do the same for C and Blood.",
    },
  ],
}

/* ---------------------------------------------------------------- from the kept copy to the page */

/** The middle and its spread: the middle half, or the smallest and largest of fewer than six. */
function side(samples) {
  if (samples.length === 1) return samples.map(number)
  const sorted = samples.toSorted((a, b) => a - b)
  const at = (part) => {
    const place = part * (sorted.length - 1)
    const below = sorted[Math.floor(place)]
    return below + (sorted[Math.ceil(place)] - below) * (place % 1)
  }
  return [
    median(samples),
    at(samples.length < 6 ? 0 : 0.25),
    at(samples.length < 6 ? 1 : 0.75),
  ].map(number)
}

/** The 95% interval of a median, from 4,000 draws that are the same every time. */
function bootstrap(values) {
  let seed = 1
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
  const draws = Array.from({ length: 4000 }, () =>
    median(values.map(() => values[Math.floor(random() * values.length)])),
  ).toSorted((a, b) => a - b)
  return [draws[100], draws[3900]]
}

const INTERVALS = {
  bootstrap: "95% interval",
  recorded: "95% interval",
  range: "smallest and largest pair",
  quartiles: "middle half of the pairs",
}

/** How many times as much the other side needs, pair by pair, so above 1 is less for ours. */
function timesOf([ours, theirs], paired) {
  const ratios = ours.map((value, at) => theirs[at] / value)
  const middle = median(ratios)
  if (paired === undefined) return [number(middle)]
  if (paired === "quartiles") return side(ratios)
  const [low, high] =
    paired === "range" ? [Math.min(...ratios), Math.max(...ratios)] : bootstrap(ratios)
  return [middle, low, high].map(number)
}

/** Everything the page shows of a station, worked out from the samples in its kept copy. */
export function racesOf(id, kept) {
  return SERIES[id].map(({ note, next, paired, total, ...series }) => {
    const { workloads, runs, ...extra } = kept.series[series.id]
    const drawn = runs.map((run) => {
      const has = run.samples.map((sides) => sides !== null)
      const two = run.samples.some((sides) => sides?.length === 2)
      const sum = (at) =>
        run.samples[0][at].map((_, round) =>
          run.samples.reduce((all, sides) => all + sides[at][round], 0),
        )
      return {
        name: run.name,
        ...(run.words === undefined ? {} : { words: run.words }),
        at: run.at,
        by: run.by,
        ...(run.old === true ? {} : { commit: run.commit }),
        source: pageOf(run),
        ...(run.repeat === true ? { repeat: true } : {}),
        ours: run.samples.map((sides, at) => (has[at] ? side(sides[0]) : null)),
        ...(two
          ? {
              theirs: run.samples.map(([, theirs]) => side(theirs)),
              times:
                run.times ??
                run.samples.map((sides) =>
                  timesOf(sides, series.peer === undefined ? paired : undefined),
                ),
            }
          : {}),
        ...(total === true
          ? {
              total: [side(sum(0)), side(sum(1))],
              totalTimes: timesOf([sum(0), sum(1)], "quartiles"),
            }
          : {}),
      }
    })
    const { clock } = series
    const interval = drawn.some(({ times }) => times?.some((item) => item.length > 1))
      ? INTERVALS[paired ?? "recorded"]
      : undefined
    const whole = { runs: drawn.map((run, at) => ({ ...run, ...pick(runs[at]) })) }
    return {
      ...series,
      workloads,
      clock,
      note: note(whole, extra),
      ...(interval === undefined ? {} : { interval }),
      ...(next === undefined ? {} : { next }),
      ...(series.baseline === undefined ? { alone: ALONE } : {}),
      runs: drawn,
    }
  })
}
const pick = ({ samples, carried = false }) => ({ samples, carried })
const pageOf = ({ source, commit }) =>
  source.run === undefined
    ? `https://github.com/${REPOSITORY}/blob/${source.commit ?? commit}/${source.path}`
    : `https://github.com/${REPOSITORY}/actions/runs/${source.run}${source.job === undefined ? "" : `/job/${String(source.job)}`}`

export const stationRuns = (id, kept) => ({
  note: "Recorded runs only. Every point names its commit, and nothing was timed for this page.",
  samples: `/starknet/${id}.json`,
  races: racesOf(id, kept),
})

/** Every sample, for the page to fetch when a station opens. In the order of `workloads` and `runs`. */
export const samplesOf = (id, kept) =>
  Object.fromEntries(
    SERIES[id].map((series) => [
      series.id,
      kept.series[series.id].runs.map(({ samples }) => samples),
    ]),
  )

/* ---------------------------------------------------------------- from GitHub to the kept copy */

const gh = (path) =>
  execFileSync("gh", ["api", `repos/${REPOSITORY}/${path}`], {
    maxBuffer: 2 ** 28,
    stdio: ["ignore", "pipe", "ignore"],
  })
const files = new Map()
const once = (key, get) => {
  if (!files.has(key)) files.set(key, get())
  return files.get(key)
}
const inGit = (commit, path) =>
  once(`${commit}:${path}`, async () => {
    const url = `https://raw.githubusercontent.com/${REPOSITORY}/${commit}/${path}`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: ${String(response.status)}`)
    return response.json()
  })
const inArtifact = (id, file) =>
  once(`artifact ${String(id)}`, () => {
    const folder = mkdtempSync(join(tmpdir(), "vm-runs-"))
    try {
      const zip = join(folder, "a.zip")
      writeFileSync(zip, gh(`actions/artifacts/${String(id)}/zip`))
      return JSON.parse(execFileSync("unzip", ["-p", zip, file], { maxBuffer: 2 ** 28 }))
    } finally {
      rmSync(folder, { recursive: true })
    }
  })
const inLog = (job) =>
  once(`job ${String(job)}`, () => gh(`actions/jobs/${String(job)}/logs`).toString())

const calls =
  (build) =>
  async ({ source }) => {
    const { workloads } = (await inArtifact(source.artifact, source.file)).builds[build]
    return Object.keys(CALLS).map((name) => {
      const { pairs, calls: count } = workloads[name]
      return [0, 1].map((at) => pairs.map((pair) => pair[at] / (count * 1000)))
    })
  }
/** Where only C was counted, the count of Rust is that of the last run that has one. */
const counts = async ({ source }, before) => {
  const file = await inArtifact(source.artifact, source.file)
  return Object.keys(CALLS).map((name, at) => {
    if (file.instructions !== undefined)
      return [[file.instructions.tuned[name] / 1e6], before.samples[at][1]]
    const { c, rust } = file.builds.tuned.workloads[name].instructions
    return [[c / 1e6], [rust / 1e6]]
  })
}
const replays = ({ source }) => {
  const rows = [...inLog(source.job).matchAll(/ sample (\S+) (\d+) (\S+) (\{.*\})/g)]
  return Object.keys(REPLAYS).map((job) =>
    ["replay", "rust"].map((mode) =>
      rows
        .filter((row) => row[1] === job && row[3] === mode)
        .toSorted((a, b) => a[2] - b[2])
        .map((row) => JSON.parse(row[4]).rss_kib / 1024),
    ),
  )
}
const programs =
  (read) =>
  async ({ source }) => {
    const { workloads } = await inGit(source.commit, source.path)
    return Object.keys(PROGRAMS).map((name) => {
      const { samples, steps_pc_segment_pc_offset_ap_fp_checksum: facts } = workloads[name]
      return ["blood-fast", "c-fast"].map((engine) =>
        samples.map((sample) => read(sample[engine], facts[0])),
      )
    })
  }
const programTimes = async ({ source }) => {
  const { workloads } = await inGit(source.commit, source.path)
  return Object.keys(PROGRAMS).map((name) => {
    const { summary } = workloads[name]
    const { median_paired_speedup_over_c_fast: value, paired_speedup_bootstrap_95: interval } =
      summary["blood-fast"]
    return [value, ...interval].map(number)
  })
}
const signedFiles = ({ source }) =>
  Promise.all(
    Object.keys(SIGNED).map((name) => inGit(source.commit, `${source.path}/${name}.json`)),
  )
const signed = (engine) => async (run) =>
  (await signedFiles(run)).map(({ runs }) =>
    [engine, "rust"].map((name) =>
      runs.flatMap((process) => process[name].map(({ ns }) => ns / 1e6)),
    ),
  )
const signedTimes = (engine) => async (run) =>
  (await signedFiles(run)).map(({ summary }) => {
    const { speedup_over_rust: value, speedup_over_rust_ci95: interval } = summary[engine]
    return [value, ...interval].map(number)
  })
const kinds = async ({ source }) => {
  const sweeps = await Promise.all(
    source.files.map((name) => inGit(source.commit, `${source.path}/${name}`)),
  )
  return sweeps[0].cases.map(({ kind, transactions }) => {
    const cases = sweeps.map((sweep) =>
      sweep.cases.find((item) => item.kind === kind && item.transactions === transactions),
    )
    return ["C_fresh", "Rust"].map((name) =>
      cases.flatMap(({ times }) => times[name].wall_ns.map((ns) => ns / 1e6)),
    )
  })
}
const mainnet = async ({ source }) => {
  const { pairs } = await inGit(source.commit, source.path)
  return pairs[0].candidate.block_ns.map((_, block) =>
    ["candidate", "baseline"].map((name) => pairs.map((pair) => pair[name].block_ns[block] / 1e6)),
  )
}
/** These files hold a third program, which is not public. It is never read. */
const mainnetBlood = async ({ source }) => {
  const rounds = await Promise.all(
    source.files.map((name) => inGit(source.commit, `${source.path}/${name}`)),
  )
  return rounds[0].blocks.map((_, block) =>
    ["blood_ns", "c_ns"].map((name) => rounds.map(({ blocks }) => blocks[block][name][0] / 1e6)),
  )
}
const builds = async ({ source }) => {
  const { machines } = await inGit(source.commit, source.path)
  return [1, 4].map((workers) => [
    machines[0].builds[`memory-${String(workers)}`].rounds.map(
      (round) => round[source.build].rss / 1024 ** 2,
    ),
  ])
}
const workers = async ({ source }) => {
  const file = await inGit(source.commit, source.path)
  return Object.keys(WORKERS).map((name) =>
    file.workers[name] === undefined
      ? null
      : [file.workers[name].samples.map(({ peak_rss_kib: peak }) => peak / 1024)],
  )
}

const READERS = {
  vm: {
    "c-time": { samples: calls("tuned") },
    "c-plain": { samples: calls("portable") },
    "c-instructions": { samples: counts },
    "c-kinds": { samples: kinds },
    "c-memory": { samples: replays },
    "blood-time": { samples: programs(({ ns }, steps) => ns / steps), times: programTimes },
    "blood-memory": { samples: programs(({ rss_kib: peak }) => peak / 1024) },
  },
  executor: {
    "c-time": { samples: signed("c"), times: signedTimes("c") },
    "c-blocks": { samples: mainnet },
    "c-memory": { samples: builds },
    "blood-time": { samples: signed("blood"), times: signedTimes("blood") },
    "blood-blocks": { samples: mainnetBlood },
    "blood-memory": { samples: workers },
  },
}
const rounded = (samples) =>
  samples.map((sides) => sides?.map((values) => values.map(number)) ?? null)

/** Reads every run again from its own commit, file or CI job. What GitHub has deleted stays as it is. */
export async function refresh(id, kept) {
  for (const [name, { samples, times }] of Object.entries(READERS[id])) {
    const { runs } = kept.series[name]
    for (const [at, run] of runs.entries()) {
      try {
        run.samples = rounded(await samples(run, runs[at - 1]))
        if (times !== undefined) run.times = await times(run)
      } catch (error) {
        if (run.samples === undefined || run.source.run === undefined) throw error
        console.warn(`${id} ${name} ${run.commit.slice(0, 7)}: kept, its CI file is gone`)
      }
      if (run.old === true) continue
      const { commit, author } = await once(`commit ${run.commit}`, () =>
        JSON.parse(gh(`commits/${run.commit}`)),
      )
      run.at = new Date(commit.committer.date).toISOString().slice(0, 19)
      run.by = author === null ? [] : [author.login]
    }
  }
  if (id === "vm") {
    const { source } = kept.series["c-memory"].bare
    const { workloads } = await inGit(source.commit, source.path)
    kept.series["c-memory"].loop = Object.keys(PROGRAMS).map((name) =>
      ["fast", "rust"].map((engine) =>
        workloads[name].samples.map((sample) => number(sample[engine].rss_kib / 1024)),
      ),
    )
  } else {
    const { runs } = kept.series["blood-memory"]
    const old = await Promise.all(runs.map(({ source }) => inGit(source.commit, source.path)))
    kept.series["blood-memory"].earlier = old.flatMap((file) =>
      file.workers.baseline.samples.map(({ peak_rss_kib: peak }) => number(peak / 1024)),
    )
  }
  return kept
}

/** One line for each list of samples, so that a change can be read. */
export const printKept = (kept) =>
  `${JSON.stringify(kept, null, 1).replace(/\[\s+(-?[\d.][^[\]{}"]*?)\s+\]/g, (_, body) => `[${body.replace(/\s+/g, " ")}]`)}\n`
