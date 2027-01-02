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
 * math   Alexandria main, or HEAD of ALEXANDRIA_DIR. Fixed test sets are computed from
 *        digest-checked snapshots. Each group starts when its tests first appear.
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

import { alexandria, groups } from "./alexandria-runs.mjs"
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
  b671b9e: {
    name: "Byte weights and search",
    change: "Streams byte weights and simplifies splits in search.",
  },
  bd16441: {
    name: "RLP decoded in place",
    change: "Decodes RLP in place, divides in pairs and merges spans.",
  },
  d6cedae: {
    name: "First sequences",
    change: "Adds a shared sequence with stable ids and batch edits.",
  },
  "0adad38": {
    name: "Direct sequence replay",
    change: "Starts a replay directly and joins leaves of two edits without a temporary log.",
  },
  "9040c03": { name: "Aligned words copied", change: "Copies aligned 248-bit words directly." },
  e193e00: {
    name: "Byte spans sliced",
    change: "Slices packed byte spans and specialises the smallest bit operations.",
  },
  cce9376: {
    name: "Compact markers",
    change: "Packs the opening markers and skips the replay for a first insertion.",
  },
  4864459: { name: "Bits reversed in parallel", change: "Reverses all bits of a limb at once." },
  c352063: {
    name: "Fewer JSON lookups",
    change: "Reads JSON with fewer lookups and reuses mismatches in search.",
  },
  "786c6c3": { name: "Leaner quicksort", change: "Drops dictionary work that quicksort repeated." },
  "1a74f5c": {
    name: "Packed 32-byte words",
    change: "Reads packed 32-byte words and pads ABI payloads directly.",
  },
  b27a204: {
    name: "Shared Bech32 state",
    change: "Shares the Bech32 checksum state and specialises its five generator bits.",
  },
  d14bb4b: {
    name: "Replay position kept",
    change: "Keeps the last replay position and moves merge cursors without an index.",
  },
  "0ba49d5": {
    name: "First voxel terrain",
    change: "Adds sparse voxel ranges and tests with 100 chunks.",
  },
  "0a88aea": {
    name: "One interval per step",
    change: "Takes one interval in each step of a sweep and skips splits it does not need.",
  },
  "14f7d11": {
    name: "Toolkit as recorded",
    change: "The collaborative data types as they stood before the newest features.",
  },
  aa08fd2: {
    name: "Packed range search",
    change: "Searches packed range ends without decoding them.",
  },
  f3ff119: {
    name: "First palettes",
    change: "Stores scattered edits as a bit mask for each colour rank.",
  },
  e458c63: {
    name: "Palette bits looked up",
    change: "Joins leaves of two strokes and looks palette bits up by quotient and remainder.",
  },
  "8eb850a": {
    name: "First causal map",
    change: "Tracks exact intervals of edits, so removed entries can be dropped.",
  },
  cbb42eb: {
    name: "Causal writes joined",
    change: "Joins causal writes and specialises how intervals merge.",
  },
  a61c5ef: {
    name: "First workshop",
    change: "Lets several players build directly, with packed plot permits.",
  },
  "1c9b74d": {
    name: "Streamed window encoding",
    change: "Encodes sparse windows as a stream, without copies of chunks.",
  },
  "1e4f209": {
    name: "Builds on palette words",
    change: "Sends builds across chunks through shared palette words.",
  },
  "9165ffc": { name: "First quotas", change: "Lets a player pass on part of a building quota." },
  6697932: {
    name: "Quotas in one pass",
    change: "Checks a quota and merges what leaves it in one pass.",
  },
  "658c833": {
    name: "First indexed editor",
    change: "Indexes mixed sequence trees for an editor.",
  },
  "4bc4d27": {
    name: "Ranks indexed later",
    change: "Indexes ranks only when a comparison needs them.",
  },
  "20fbc62": {
    name: "First packed builds",
    change: "Packs four brush strokes into one word and settles each page once.",
  },
  ae6af78: {
    name: "Cuboids stamped directly",
    change: "Stamps a cuboid with one repeated row instead of an interval for each row.",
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

const known = (commit) => Object.keys(WORDS).some((item) => commit.startsWith(item))
/** A commit that nobody has named yet keeps its own first line. */
function titled(subject) {
  const cut = subject.length > 32 ? subject.slice(0, 32).replace(/[,\s]+\S*$/, "") + "…" : subject
  return { name: cut, change: subject.replace(/\.?$/, ".") }
}
/** One stress test, which two packages run, leads the saving of the suite. Without it the rest is told. */
function stress(live, { stress: of }) {
  const [then, now] = [live[0], live.at(-1)].map(({ commit }) => of[commit])
  const rest = (then.all - now.all) / then.all
  const without = percent(now.all - now.stress, then.all - then.stress)
  const part = (then.stress - now.stress) / (then.all - now.all)
  if (!(rest > 0)) return ""
  return `One bit array stress test, run in two packages, is ${(part * 100).toFixed(0)}% of the saving. Without it the suite is down ${Math.abs(without).toFixed(1)}%.`
}

/** Keep additions out of existing cohorts, retaining all dates and regressions. */
export function mathRuns(history, data = read("src/data/content/gas/math-cohorts.json")) {
  const all = commitsOf(history)
  const first = all.findIndex(({ commit }) => WORDS[commit]?.sameCode)
  if (first < 1) throw Error("Missing same-code Alexandria baseline")
  for (const { commit, entry } of all) {
    if (data.cohorts[commit]?.sha256 !== entry.sha256)
      throw Error("Missing Alexandria snapshot " + commit)
  }
  const live = all.slice(first)
  const latest = live.at(-1).entry
  const older = (id, pick) => {
    const { commit, entry } = live[0]
    const old = all[first - 1]?.entry
    if (old === undefined) return ""
    const [now, before] = [pick(live[0]), pick(all[first - 1])]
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
  const pair = (id, name) => {
    const rows = data.pairs[live.at(-1).commit][id]
    return rows[Object.keys(rows).find((key) => key.endsWith(name))]
  }
  const times = (id, slow, fast) =>
    (pair(id, slow).l2_gas / pair(id, fast).l2_gas).toFixed(1) + " times"
  const writes = (id) =>
    `from ${pair(id, "_single_calls").writes} to ${pair(id, "_compact").writes}`
  const dearer = percent(
    pair("uniform", "_palette").l2_gas,
    pair("uniform", "_ranges").l2_gas,
  ).toFixed(1)
  // Two designs on the same commit are a choice, not progress, so they are told beside the line.
  const context = {
    all: stress(live, data),
    legacy: "These are the collaborative types as they stood before the newest features.",
    sequences: `An indexed sequence renders 64 edits at the front ${times("reverse", "reference_reverse_64", "indexed_reverse_64")} cheaper than a plain replay.`,
    palettes: `For a striped layer a palette is ${times("striped", "_points", "_palette")} cheaper than points. For a uniform layer it costs ${dearer}% more than ranges.`,
    workshop:
      "The large step is a move from points to palettes. The two store data differently, and the cost of moving over is not counted.",
    packed: `One packed call in place of single calls takes storage writes ${writes("banner")} for a banner and ${writes("bridge")} for a bridge. Single calls are in this mean too.`,
    editor: "Some histories with edits at the same time still need a full replay.",
    causal: `A compressed refresh of 64 entries is ${times("refresh", "_explicit", "_compressed")} cheaper than an explicit one.`,
  }
  const series = ([id, label]) => {
    const pick = ({ commit }) => data.cohorts[commit].groups[id]
    const start = live.findIndex((row) => pick(row) !== undefined)
    if (start < 0) return []
    const commits = live.slice(start)
    const size = pick(commits[0]).tests
    for (const [index, { commit, entry }] of commits.entries()) {
      const last = commits[index - 1]
      if (last === undefined) continue
      if (pick({ commit }).tests !== size || entry.previous !== last.commit)
        throw new Error(`${commit} does not follow the run before it`)
      if (
        toolsOf(entry) !== toolsOf(last.entry) &&
        !(known(commit) && wordsFor(commit, entry).sameCode)
      )
        throw new Error(`${commit} has other tools, so measure the code before it on them first`)
    }
    const moved = ({ commit }) => {
      const { cheaper, dearer } = pick({ commit }).matched
      return cheaper + dearer > 0
    }
    // A commit that moved nothing here was not work on this group, so it has no row. The kept copy has
    // every commit.
    const shown = commits.filter((row, index) => index === 0 || moved(row))
    const hidden = commits.length - shown.length
    return [
      gasSeries({
        id,
        label,
        start: "Baseline",
        title: `Mean gas, ${size.toLocaleString("en-GB")} tests`,
        names: ["Mean"],
        each: "test",
        against: "the code before",
        tools: shown.map(({ entry }) => toolsOf(entry)),
        runs: shown.map((row) => {
          const { commit, entry, at } = row
          const index = commits.indexOf(row)
          const now = pick({ commit })
          const subject = data.cohorts[commit].subject
          const { name, change, by, oldCompiler } = wordsFor(commit, {
            ...entry,
            ...(known(commit) ? {} : titled(subject)),
          })
          const before = index === 0 ? undefined : pick(commits[index - 1])
          const retooled = before && toolsOf(entry) !== toolsOf(commits[index - 1].entry)
          const between = oldCompiler?.[id]
          return {
            name,
            change: index === 0 && start === 0 ? change + older(id, pick) : change,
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
        note: `Estimated L2 gas for each Foundry test, setup and checks included, without network fees. The same ${size.toLocaleString("en-GB")} tests are measured on every commit, of ${latest.totals.tests.toLocaleString("en-GB")} in the library now.${hidden > 0 ? ` ${String(hidden)} commits that changed none of them are left out.` : ""} A few large tests lead the mean, so read it with the median. ${context[id] ?? ""}`.trim(),
      }),
    ]
  }
  const [whole, ...more] = Object.entries(groups).flatMap(series)
  return { ...whole, more }
}

function refreshMath() {
  const { raw, data } = alexandria()
  const result = mathRuns(JSON.parse(raw), data)
  const dir = new URL("src/data/content/gas/", web)
  writeFileSync(new URL("math.json", dir), raw)
  writeFileSync(new URL("math-cohorts.json", dir), JSON.stringify(data, null, 2) + "\n")
  return result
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
    math: refreshMath,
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
