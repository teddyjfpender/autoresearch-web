/**
 * Fills the recorded runs of two Starknet stations in apps/web/public/starknet.json:
 *   node scripts/import-starknet-runs.mjs
 *
 * rv64   every complete basket in the Ethereum mission's board.json, with its 15 block times. Two cards
 *        are other hardware than one, so they are a second entry in `more` and never share a line.
 * cairo  every reviewed candidate of the CUDA mission, from its public repository at the commit in
 *        repo-pins.json. Each value is the measured baseline times that candidate's own paired
 *        ratio, as on the mission's page. Rows the source calls a model are never read.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const manifest = read("public/starknet.json")
  manifest.progress = {
    rv64: ethereumRuns(read("src/data/content/stwo-ethereum/board.json")),
    cairo: await cairoRuns(),
  }
  const { format, resolveConfig } = await import("prettier")
  const file = fileURLToPath(new URL("public/starknet.json", web))
  const options = { ...(await resolveConfig(file)), filepath: file }
  writeFileSync(file, await format(JSON.stringify(manifest, null, 2), options))
}
