import starknet from "../../public/starknet.json"
import games from "../../public/games.json"
import type { StackManifest } from "./stack-manifest"

/** Stations are named across every map, so an id is never used twice. */
const MAPS: readonly StackManifest[] = [starknet, games]

const ISSUES = "https://github.com/teddyjfpender/autoresearch-web/issues"
const github = (path: string) => `https://github.com/${path}`

/** What a station is, how it is measured and the first thing to try: its text on the map. */
export function station(id: string) {
  const map = MAPS.find((item) => Object.hasOwn(item.nodes, id))
  const [name = id, status = "", repo = "", role = "", metric = "", task = ""] =
    map?.nodes[id] ?? []
  const { input = "", output = "" } = map?.interfaces[id] ?? {}
  const implementations = Object.entries(map?.implementations?.[id] ?? {}).map(([label, path]) => ({
    name: label,
    href: github(path),
  }))
  const guide = map?.guides?.[id]
  const finish = map?.finish?.[id] ?? []
  // A note alone says what is known, and not that anything was measured.
  const started = Object.keys(map?.progress?.[id] ?? {}).some((key) => key !== "note")
  return {
    id,
    name,
    status,
    repo,
    role,
    metric,
    task,
    input,
    output,
    implementations,
    guide,
    finish,
    started,
  }
}

/** The station as a plain-text brief, for a person or an agent to work from. */
export function stationBrief(id: string): string {
  const { name, role, input, output, metric, task, repo, implementations, finish } = station(id)
  return [
    name,
    role,
    `${input} → ${output}`,
    `Measured by: ${metric}`,
    `First experiment: ${task}`,
    finish.length > 0
      ? `Finished means: ${finish.join(" ")}`
      : "Pin commits, inputs and hardware. Attach commands, raw timings, correctness checks and an independent rerun.",
    repo === "" ? "" : `Source: ${github(repo)}`,
    implementations.map((item) => `${item.name}: ${item.href}`).join("\n"),
    `See who else is on it before you start: ${ISSUES}?q=${encodeURIComponent(`is:issue "[${id}]" in:title`)}`,
  ]
    .filter((line) => line !== "")
    .join("\n\n")
}

/** Ways to start on a station before its challenge opens. Each one drafts a GitHub issue. */
const WAYS_IN = [
  {
    id: "baseline",
    label: "Set the first baseline",
    title: "First baseline",
    ask: [
      "What I will measure, and on which hardware:",
      "Commits and inputs, pinned:",
      "Commands someone else can rerun:",
    ],
  },
  {
    id: "improve",
    label: "Propose a better version",
    title: "A better version",
    ask: [
      "What I would change, and why it should help:",
      "What could get worse:",
      "How I would show it, from the same view or the same inputs:",
    ],
  },
  {
    id: "check",
    label: "Try to break the check",
    title: "A case the check misses",
    ask: [
      "A wrong result that would still pass:",
      "Why the check misses it:",
      "How the check could catch it:",
    ],
  },
  {
    id: "implementation",
    label: "Add an implementation",
    title: "New implementation",
    ask: [
      "Language and repository:",
      "What it runs today, and what it does not:",
      "How it compares with the reference:",
    ],
  },
  {
    id: "question",
    label: "Ask a question",
    title: "Question",
    ask: ["What I want to understand or change:"],
  },
] as const

export function waysIn(id: string) {
  const { name, metric, task, implementations, started } = station(id)
  const skipped = [
    started ? "baseline" : "improve",
    implementations.length > 0 ? "" : "implementation",
  ]
  return WAYS_IN.filter((way) => !skipped.includes(way.id)).map((way) => {
    const body = [
      `**${name}** · measured by ${metric}`,
      `> ${task}`,
      ...way.ask.map((line) => `**${line}**\n`),
    ].join("\n\n")
    const query = new URLSearchParams({ title: `[${id}] ${way.title}`, body })
    return { id: way.id, label: way.label, href: `${ISSUES}/new?${query.toString()}` }
  })
}
