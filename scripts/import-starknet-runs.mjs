/**
 * Fills the recorded runs of two Starknet stations in apps/web/public/starknet.json:
 *   node scripts/import-starknet-runs.mjs
 *
 * rv64   every dated round in the Ethereum mission's board.json.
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

export function ethereumRuns(board) {
  const merged = new Map(board.submissions.map((item) => [item.id, item.state === "merged"]))
  const runs = board.rounds
    .filter((item) => item.recordedAt && item.boundary === "ticket")
    .map((item) => ({
      at: utc(item.recordedAt),
      name: item.label,
      change: `${firstSentence(item.change)}${merged.get(item.submission) ? "" : " Not verified yet."}`,
      value: mean(item.blocks.map((block) => block.total)),
    }))
    .toSorted((a, b) => a.at.localeCompare(b.at))
  return progress(
    `Mean time from ticket to root, ${String(board.blocks.length)} blocks`,
    ["Mean"],
    runs,
    "On one RTX PRO 6000. The reference used two builds. The later runs come from an open pull request and use one.",
  )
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
  writeFileSync(new URL("public/starknet.json", web), `${JSON.stringify(manifest, null, 2)}\n`)
}
