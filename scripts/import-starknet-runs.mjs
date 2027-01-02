/**
 * Fills the recorded runs of the Starknet stations in apps/web/public/starknet.json:
 *   node scripts/import-starknet-runs.mjs              every station
 *   node scripts/import-starknet-runs.mjs clob math    only these
 *
 * rv64   every complete basket in the Ethereum mission's board.json, with its 15 block times. Two cards
 *        are other hardware than one, so they are a second entry in `more` and never share a line.
 * cairo  every reviewed candidate of the CUDA mission, from its public repository at the commit in
 *        repo-pins.json. Each value is the measured baseline times that candidate's own paired
 *        ratio, as on the mission's page. Rows the source calls a model are never read.
 * clob   every commit in the order book's own bench/history.json, and
 * math   every commit in the Alexandria fork's. Each is read from its public repository at the newest
 *        commit and kept under src/data/content/gas. A new commit needs its words in WORDS below,
 *        unless its entry has a "name" and a "change" of its own. A commit that moves to other tools
 *        must be marked sameCode, and is never counted as a change to the library.
 * hairy  every count of the open obligations in Hairy Cairo, from the page its release gate is recorded
 *        on, at the commits in src/data/content/proof-gate/hairy.json.
 * lean   how many theorems of the Cairo VM the proof atlas holds. What is open there has no public count.
 * node   every measurement in src/data/content/node.json. Its repository is private, so nothing is read
 *        from there: a new result is added to that file by hand, without links or numbers of its pull requests.
 * vm, executor  every run listed in src/data/content/vm, read again by commit and path, or from its
 *        CI job. See vm-runs.mjs. It needs the gh command, signed in.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { gunzipSync } from "node:zlib"

import { printKept, refresh, samplesOf, stationRuns } from "./vm-runs.mjs"

const web = new URL("../apps/web/", import.meta.url)
const read = (name) => JSON.parse(readFileSync(new URL(name, web), "utf8"))
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length
const geomean = (values) => Math.exp(mean(values.map(Math.log)))
const round = (value) => Number(value.toFixed(3))
/** UTC without its mark, as in games.json. */
const utc = (date) => new Date(date).toISOString().slice(0, 19)
const firstSentence = (text) => /^.*?[.](?=\s|$)/.exec(text)[0]
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)
const progress = (title, names, runs, note) => ({
  rounds: runs.map(({ name, change, at }) => ({ name, change, at })),
  history: { title, unit: "s", names, points: runs.map(({ at, value }) => [at, round(value)]) },
  note,
})

const range = ({ value, low, high }) => ({
  value: round(value),
  low: round(low),
  high: round(high),
})

function ethereumSeries(board, hardware, label, note) {
  const merged = new Map(board.submissions.map((item) => [item.id, item.state === "merged"]))
  const names = new Map(board.rounds.map((item) => [item.id, item.label]))
  // The records list their blocks in different orders. Here every run has them in the basket's.
  const basket = board.blocks.map(({ block }) => block)
  const inOrder = ({ id, blocks }) => {
    const byNumber = new Map(blocks.map((item) => [item.block, item]))
    return basket.map((block) => {
      const item = byNumber.get(block)
      if (item === undefined) throw new Error(`${id} has no block ${String(block)}`)
      return item
    })
  }
  const runs = board.rounds
    .filter((item) => item.hardware === hardware)
    .map((item) => ({
      ...item,
      blocks: inOrder(item),
      at: utc(item.recordedAt),
      verified: merged.get(item.submission),
    }))
    .toSorted((a, b) => a.at.localeCompare(b.at))
  const series = progress(
    "Mean time, ticket to root",
    ["Mean"],
    runs.map((item) => ({
      at: item.at,
      name: item.label,
      change: firstSentence(item.change),
      value: mean(item.blocks.map((block) => block.total)),
    })),
    note,
  )
  return {
    id: hardware,
    label,
    ...series,
    rounds: series.rounds.map((entry, index) => {
      const { authors, verified, diagnostic, blocks, versus } = runs[index]
      const again = blocks.flatMap(({ block, trials }) =>
        trials.length > 1 ? [{ block, times: trials.map(round) }] : [],
      )
      return {
        ...entry,
        by: authors.map((author) => author.login),
        verified,
        ...(diagnostic ? { diagnostic } : {}),
        ...(again.length === 0 ? {} : { again }),
        ...(versus === null
          ? {}
          : {
              versus: {
                name: names.get(versus.round),
                faster: versus.faster,
                blocks: versus.blocks,
                seconds: range(versus.seconds),
                percent: range(versus.percent),
              },
            }),
      }
    }),
    history: {
      ...series.history,
      // Two runs can be minutes apart and the next two weeks away, so each has an equal step.
      axis: "runs",
      decimals: 2,
      spread: {
        label: board.statistics.label,
        low: runs.map((item) => round(item.interval.low)),
        high: runs.map((item) => round(item.interval.high)),
      },
      samples: {
        label: "Each block",
        blocks: basket,
        values: runs.map((item) => item.blocks.map((block) => round(block.total))),
      },
    },
  }
}

export function ethereumRuns(board) {
  return {
    ...ethereumSeries(
      board,
      "1x-pro6000",
      "One RTX PRO 6000",
      "The reference used two builds. The two runs of 27 November come from an open pull request and are not verified.",
    ),
    more: [
      ethereumSeries(
        board,
        "2x-pro6000",
        "Two RTX PRO 6000",
        "The mean is per block. One proof on both cards has the lowest, but took 316 s for all 15 blocks, against 171 s with one block per card. The records call these timings diagnostic.",
      ),
    ],
  }
}

const REPOSITORY = "teddyjfpender/stwo-cuda-challenge"
async function cairoRuns() {
  const { sha } = read("src/data/content/repo-pins.json")[REPOSITORY]
  const get = async (url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: ${String(response.status)}`)
    return response
  }
  const file = async (path) =>
    (await get(`https://raw.githubusercontent.com/${REPOSITORY}/${sha}/${path}`)).text()
  const table = async (path) => {
    const [header, ...lines] = (await file(path)).trim().split(/\r?\n/)
    const columns = header.split("\t")
    return lines.map((line) => {
      const cells = line.split("\t")
      return Object.fromEntries(columns.map((column, index) => [column, cells[index]]))
    })
  }
  const sources = JSON.parse(await file("data/site/sources.json"))
  const [summary, reviews, research] = await Promise.all(
    [sources.summary, sources.reviews, sources.research].map(table),
  )
  const jobs = summary.filter((row) => row.family === "pie")
  const baseline = geomean(jobs.map((row) => Number(row.proof_stage_s)))
  const runs = await Promise.all(
    reviews.map(async (review) => {
      const rows = research.filter(
        (row) =>
          row.record_kind === "submission" &&
          row.head_sha === review.head_sha &&
          row.family === "pie",
      )
      if (rows.length !== jobs.length) throw new Error(`PR #${review.pr_number} is not complete`)
      const { commit } = await (
        await get(`https://api.github.com/repos/${REPOSITORY}/commits/${review.head_sha}`)
      ).json()
      const accepted = review.review_state === "promoted_direct"
      return {
        at: utc(commit.committer.date),
        name: `PR #${review.pr_number}`,
        change: `${capital(review.title.replace(/^Research: /, ""))}. ${accepted ? "Accepted as unranked research." : "Research only."}`,
        value:
          baseline *
          geomean(rows.map((row) => Number(row.candidate_proof_s) / Number(row.baseline_proof_s))),
      }
    }),
  )
  const recorded = progress(
    `Cairo proof time, ${String(jobs.length)} Starknet jobs`,
    ["Candidate"],
    runs.toSorted((a, b) => a.at.localeCompare(b.at)),
    `The baseline is ${baseline.toFixed(3)} s. Unranked, on one H200, without aggregation. Each run is timed beside the baseline, and placed by the date of its commit.`,
  )
  return { ...recorded, runs: REPOSITORY }
}

/** What each measured commit did. The histories hold figures only. */
const WORDS = {
  a4600c47bece7d35e291d1041d45b802ace5ae44: {
    name: "Packing and price maths",
    change: "Packs four amounts into one word and works out prices in fixed point.",
  },
  d1e33f9: {
    name: "Fewer book reads",
    change: "Reads the price map and the pending amount once, not twice, when making and claiming.",
  },
  "6d2cfcc0954c8d7796f028b25336faa8e9378da8": {
    name: "Upstream, older tools",
    change: "Alexandria as published, on Scarb 2.16 and Foundry 0.56.",
    by: ["keep-starknet-strange"],
  },
  fe04a2ce4762b35cb31f0c001d1c4b88b10b3e96: {
    name: "Original library",
    change: "Alexandria as published, on the tools that every later run uses.",
    by: ["keep-starknet-strange"],
    sameCode: true,
    // L2 gas of this code in a run with Foundry 0.65 and still Scarb 2.16, which sets the newer
    // prices and test accounting apart from the newer compiler.
    oldCompiler: {
      all: 8_785_100_793,
      alexandria_math: 2_099_214_579,
      alexandria_bytes: 764_430_046,
      alexandria_btc: 3_442_132_855,
      alexandria_storage: 873_679_839,
    },
  },
  f9b91fbb3d9b3379a402ef1e38ad981dadd3bc05: {
    name: "Byte operations",
    change: "Reverses bytes natively and writes Bitcoin words in fixed-width pieces.",
  },
}
const wordsFor = (commit, entry) => {
  const key = Object.keys(WORDS).find((item) => commit.startsWith(item))
  const words = entry.change === undefined ? WORDS[key] : entry
  if (words === undefined) throw new Error(`${commit} needs a name and a change in WORDS`)
  return { by: ["teddyjfpender"], ...words }
}
const millions = (gas) => Number((gas / 1e6).toFixed(6))
const percent = (now, before) => round((now / before - 1) * 100)
const TOOLS = { scarb: "Scarb", snforge: "Foundry" }
const toolsOf = ({ versions }) =>
  Object.entries(versions)
    .map(([tool, text]) => {
      const [version] = /\d+(?:\.\d+)+(?:-[\w.]+)?/.exec(text)
      return `${TOOLS[tool] ?? tool} ${version.replace(/\.0$/, "")}`
    })
    .join(", ")
const commitsOf = (history) =>
  Object.entries(history)
    .map(([commit, entry]) => ({ commit, entry, at: utc(entry.committed_at) }))
    .toSorted((a, b) => a.at.localeCompare(b.at))

/** Gas is exact, so a rerun gives the same figure. The spread is across calls, never between runs. */
function gasSeries({ id, label, title, names, each, against, runs, note, ...history }) {
  return {
    id,
    label,
    rounds: runs.map(({ name, change, at, by, median, p95, versus, retooled }) => ({
      name,
      change,
      at,
      by,
      gas: {
        median: millions(median),
        p95: millions(p95),
        ...(versus ? { versus } : {}),
        ...(retooled ? { retooled } : {}),
      },
    })),
    history: {
      title,
      unit: "M gas",
      names,
      points: runs.map(({ at, values }) => [at, ...values.map(millions)]),
      axis: "runs",
      decimals: 3,
      each,
      against,
      ...history,
    },
    note,
  }
}

/** The same calls on every commit. The first point is the original contract, which they all start from. */
export function clobRuns(history) {
  const commits = commitsOf(history)
  const [first] = commits
  if (new Set(commits.map(({ entry }) => entry.workloads_sha256)).size !== 1)
    throw new Error("The order book's calls have changed, so its commits no longer compare")
  const series = (id, label, pick) => {
    const original = pick(first.entry.stages.baseline)
    const per = ({ gas, calls }) => gas / calls
    const workloads = Object.keys(first.entry.stages.baseline.scenarios)
    const stages = [
      first.entry.stages.baseline,
      ...commits.map(({ entry }) => entry.stages.selected),
    ]
    return gasSeries({
      id,
      label,
      title: id === "all" ? "Mean gas, 1,473 calls" : `Mean gas, ${String(original.calls)} calls`,
      names: ["Checked class", "Cairo alone"],
      each: "call",
      against: "the original",
      start: "Original",
      ...(id === "all"
        ? {
            samples: {
              label: "Each workload",
              blocks: workloads,
              values: stages.map(({ scenarios }) =>
                workloads.map((name) => millions(per(scenarios[name]))),
              ),
            },
          }
        : {}),
      runs: [
        {
          name: "Original contract",
          change: "The Clober order book, with only the edits it needs to build on Cairo 2.22.",
          by: ["clober-dex"],
          at: first.at,
          values: [per(original), per(original)],
          median: original.gas_median_low,
          p95: original.gas_p95,
        },
        ...commits.map(({ commit, entry, at }) => {
          const now = pick(entry.stages.selected)
          const before = pick(entry.stages.baseline)
          if (before.gas !== original.gas) throw new Error(`${commit} has another original`)
          const { name, change, by } = wordsFor(commit, entry)
          return {
            name,
            change,
            by,
            at,
            values: [per(now), per(pick(entry.stages.source))],
            median: now.gas_median_low,
            p95: now.gas_p95,
            versus: {
              percent: percent(now.gas, before.gas),
              cheaper: now.cheaper,
              dearer: now.dearer,
              of: now.calls,
            },
          }
        }),
      ],
      note: "Local execution gas, without hooks, token transfers, validation or fees. The checked class is the Cairo build after a Sierra pass that hc-check verifies. Returns, panics and the order of effects match the original, and no call may cost more than it did there.",
    })
  }
  const [all, ...more] = [
    series("all", "All calls", (stage) => stage.total),
    ...["make", "take", "claim", "cancel"].map((name) =>
      series(name, capital(name), (stage) => stage.entries[name]),
    ),
  ]
  return { ...all, more }
}

/**
 * Every test in the suite, and four of its packages. Gas depends on the tools as well
 * as on the code, so a run is compared only with one on the same tools, and other tools start a new line.
 */
export function mathRuns(history) {
  const all = commitsOf(history)
  // The baseline is the original code on the tools that the first change to it was measured with.
  // A run of that same code on older tools stays in the kept copy, and in the baseline's own words.
  const first = all.findIndex(({ commit, entry }, index) => {
    const next = all[index + 1]
    return next === undefined || wordsFor(next.commit, next.entry).sameCode !== true
  })
  const commits = all.slice(first)
  const parts = ["math", "bytes", "btc", "storage"]
  const tested = Object.values(commits.at(-1).entry.packages).filter(({ tests }) => tests > 0)
  const older = (id, pick) => {
    const { commit, entry } = commits[0]
    const old = all[first - 1]?.entry
    if (old === undefined) return ""
    const [now, before] = [pick(entry), pick(old)]
    if (now.tests !== before.tests)
      throw new Error(`${commit} has other tests than the older tools`)
    const between = wordsFor(commit, entry).oldCompiler?.[id]
    const side = (value) =>
      `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(Math.abs(value) < 0.1 ? 2 : 1)}%`
    const split =
      between === undefined
        ? ""
        : ` Starknet prices and test accounting give ${side(percent(between, before.l2_gas))}, the newer compiler ${side(percent(now.l2_gas, between))}.`
    return ` On ${toolsOf(old).replace(", ", " and ")} the same code read ${(before.l2_gas / before.tests / 1e6).toFixed(3)} M.${split}`
  }
  const series = (id, label, pick) =>
    gasSeries({
      id,
      label,
      start: "Baseline",
      title: `Mean gas, ${pick(commits[0].entry).tests.toLocaleString("en-GB")} tests`,
      names: ["Mean"],
      each: "test",
      against: "the code before",
      tools: commits.map(({ entry }) => toolsOf(entry)),
      runs: commits.map(({ commit, entry, at }, index) => {
        const now = pick(entry)
        const { name, change, by, sameCode, oldCompiler } = wordsFor(commit, entry)
        const before = index === 0 ? undefined : pick(commits[index - 1].entry)
        if (before && (now.tests !== before.tests || entry.previous !== commits[index - 1].commit))
          throw new Error(`${commit} does not follow the run before it`)
        const retooled = before && toolsOf(entry) !== toolsOf(commits[index - 1].entry)
        if (retooled && sameCode !== true)
          throw new Error(`${commit} has other tools, so measure the code before it on them first`)
        const between = oldCompiler?.[id]
        return {
          name,
          change: index === 0 ? change + older(id, pick) : change,
          by,
          at,
          values: [now.l2_gas / now.tests],
          median: now.median_low_l2,
          p95: now.p95_l2,
          ...(before
            ? {
                [retooled ? "retooled" : "versus"]: {
                  percent: percent(now.l2_gas, before.l2_gas),
                  cheaper: now.matched.cheaper,
                  dearer: now.matched.dearer,
                  of: now.tests,
                  ...(retooled && between
                    ? {
                        prices: percent(between, before.l2_gas),
                        compiler: percent(now.l2_gas, between),
                      }
                    : {}),
                },
              }
            : {}),
        }
      }),
      note: `Estimated L2 gas for each Foundry test, harness included, with fuzzer seed 424242. All 1,474 tests pass in every run. Gas also depends on the tools: the prices of Starknet, how Foundry counts a test, and the compiler. So the baseline is the original code on the same tools as the changes, and a run on other tools starts a new line. The mean leans on a few large stress tests, so read it with the median. Only ${parts.length} of the ${tested.length} packages with tests are shown apart, and the whole library holds them all.`,
    })
  const [whole, ...more] = [
    series("all", "Whole library", (entry) => entry.totals),
    ...parts.map((name) =>
      series(`alexandria_${name}`, name === "btc" ? "BTC" : capital(name), (entry) => {
        return entry.packages[`alexandria_${name}`]
      }),
    ),
  ]
  return { ...whole, more }
}

/** The newest history of a public repository, kept beside the site's other data. */
async function gasHistory(id, repository) {
  const url = `https://raw.githubusercontent.com/${repository}/main/bench/history.json`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${String(response.status)}`)
  const text = await response.text()
  writeFileSync(fileURLToPath(new URL(`src/data/content/gas/${id}.json`, web)), text)
  return JSON.parse(text)
}

/** Every side of the node. An `against` of up to 9 is the place of the run it was measured beside. */
export const nodeRuns = ({ note, gauges, checks }) => ({
  note,
  gauges: gauges.map((gauge) => ({
    ...gauge,
    runs: gauge.runs.map((run) =>
      Number.isInteger(run.against) && run.against < 10
        ? { ...run, against: gauge.runs[run.against].value[0] }
        : run,
    ),
  })),
  checks,
})

/** What the release gate found open, run by run, with nothing assumed. */
export const proofRuns = ({ runs }) => {
  const { programs, clean, open } = runs.at(-1)
  return {
    rounds: runs.map(({ name, change, at }) => ({ name, change, at })),
    history: {
      title: "Open proof obligations",
      unit: "lines",
      names: ["Open"],
      decimals: 0,
      points: runs.map((run) => [run.at, run.open]),
    },
    note: `Counted by the release gate over ${programs} programs, each compiled in two ways, with nothing assumed. A line can hold many statements. Not finished: ${clean} of ${programs * 2} program routes have nothing open. Last counted on ${new Date(`${runs.at(-1).at}Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}.`,
  }
}

async function gateRuns() {
  const path = "src/data/content/proof-gate/hairy.json"
  const kept = read(path)
  const fetched = async (url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: ${String(response.status)}`)
    return response
  }
  const runs = await Promise.all(
    kept.runs.map(async (run) => {
      const [text, { commit }] = await Promise.all([
        fetched(
          `https://raw.githubusercontent.com/${kept.repository}/${run.page}/${kept.page}`,
        ).then((response) => response.text()),
        fetched(`https://api.github.com/repos/${kept.repository}/commits/${run.commit}`).then(
          (response) => response.json(),
        ),
      ])
      // The page has the newest count first, and the one it started from under its own heading.
      const from = run.section === undefined ? 0 : text.indexOf(`\n## ${run.section}`)
      const part = text.slice(from)
      if (from < 0 || !text.includes(run.commit)) throw new Error(`${run.page} lacks ${run.commit}`)
      const first = (row) => Number(new RegExp(`${row}[^|]*\\| \\**([\\d,]+)`).exec(part)[1])
      return {
        ...run,
        at: utc(commit.committer.date),
        open: first("\\*\\*Open lines"),
        clean: first("\\*\\*Clean routes"),
        programs: Number(/Corpus: (\d+) programs on two routes/.exec(text)[1]),
      }
    }),
  )
  writeFileSync(
    fileURLToPath(new URL(path, web)),
    `${JSON.stringify({ ...kept, runs }, null, 2)}\n`,
  )
  return proofRuns({ runs })
}

/** What the atlas can say about the Cairo VM: the theorems it holds are whole. */
export function atlasNote(atlas) {
  const held = atlas.nodes.filter(({ id, kind }) => id.startsWith("vm/") && kind === "theorem")
  if (held.some(({ axioms }) => axioms.includes("sorryAx"))) throw new Error("A proof has a sorry")
  return {
    note: `The proof atlas holds ${held.length} of its theorems, and none has a sorry. How much is still open has no public count yet, so this is not a claim that the VM is fully proved.`,
  }
}
const atlasFile = () =>
  JSON.parse(gunzipSync(readFileSync(new URL("public/proofs/atlas.json.gz", web))))

/** The Cairo VM and the Blockifier: the copy is the list of runs, and it holds every sample. */
async function vmRuns(id) {
  const path = `src/data/content/vm/${id}.json`
  const kept = await refresh(id, read(path))
  writeFileSync(fileURLToPath(new URL(path, web)), printKept(kept))
  const samples = new URL(`public/starknet/${id}.json`, web)
  writeFileSync(fileURLToPath(samples), `${JSON.stringify(samplesOf(id, kept))}\n`)
  return stationRuns(id, kept)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const manifest = read("public/starknet.json")
  const stations = {
    rv64: () => ethereumRuns(read("src/data/content/stwo-ethereum/board.json")),
    cairo: cairoRuns,
    clob: async () => clobRuns(await gasHistory("clob", "teddyjfpender/cairo-clob")),
    math: async () => mathRuns(await gasHistory("math", "teddyjfpender/alexandria")),
    node: () => nodeRuns(read("src/data/content/node.json")),
    hairy: gateRuns,
    lean: () => atlasNote(atlasFile()),
    vm: () => vmRuns("vm"),
    executor: () => vmRuns("executor"),
  }
  const asked = process.argv.slice(2)
  for (const id of asked.length > 0 ? asked : Object.keys(stations))
    manifest.progress[id] = await stations[id]()
  const { format, resolveConfig } = await import("prettier")
  const file = fileURLToPath(new URL("public/starknet.json", web))
  const options = { ...(await resolveConfig(file)), filepath: file }
  writeFileSync(file, await format(JSON.stringify(manifest, null, 2), options))
}
