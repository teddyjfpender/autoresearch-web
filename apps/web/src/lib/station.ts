import starknet from "../../public/starknet.json"
import type { StackManifest } from "./stack-manifest"

/** Stations are named across every map, so an id is never used twice. */
const MAPS: readonly StackManifest[] = [starknet]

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
  return { id, name, status, repo, role, metric, task, input, output, implementations }
}

/** The stop after this one on its line, or null at the terminus. */
export function nextStop(id: string): { id: string; name: string } | null {
  const steps =
    MAPS.flatMap((map) => map.tracks).find((track) => track.steps.includes(id))?.steps ?? []
  const next = steps[steps.indexOf(id) + 1]
  return next === undefined ? null : { id: next, name: station(next).name }
}

/** The station as a plain-text brief, for a person or an agent to work from. */
export function stationBrief(id: string): string {
  const { name, role, input, output, metric, task, repo, implementations } = station(id)
  return [
    name,
    role,
    `${input} → ${output}`,
    `Measured by: ${metric}`,
    `First experiment: ${task}`,
    "Pin commits, inputs and hardware. Attach commands, raw timings, correctness checks and an independent rerun.",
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
  const { name, metric, task, implementations } = station(id)
  return WAYS_IN.filter((way) => way.id !== "implementation" || implementations.length > 0).map(
    (way) => {
      const body = [
        `**${name}** · measured by ${metric}`,
        `> ${task}`,
        ...way.ask.map((line) => `**${line}**\n`),
      ].join("\n\n")
      const query = new URLSearchParams({ title: `[${id}] ${way.title}`, body })
      return { id: way.id, label: way.label, href: `${ISSUES}/new?${query.toString()}` }
    },
  )
}
