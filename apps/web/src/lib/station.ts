import manifest from "../../public/starknet.json"

export type StationId = keyof typeof manifest.nodes

const ISSUES = "https://github.com/teddyjfpender/autoresearch-web/issues"

/** What a station is, how it is measured and the first thing to try: its text on the map. */
export function station(id: StationId) {
  const [name = id, status = "", repo = "", role = "", metric = "", task = ""] = manifest.nodes[id]
  return { id, name, status, repo, role, metric, task, ...manifest.interfaces[id] }
}

/** The stop after this one on its line, or null at the terminus. */
export function nextStop(id: StationId): { id: StationId; name: string } | null {
  const steps = manifest.tracks.find((track) => track.steps.includes(id))?.steps ?? []
  const next = steps[steps.indexOf(id) + 1] as StationId | undefined
  return next === undefined ? null : { id: next, name: station(next).name }
}

/** The station as a plain-text brief, for a person or an agent to work from. */
export function stationBrief(id: StationId): string {
  const { name, role, input, output, metric, task, repo } = station(id)
  return [
    name,
    role,
    `${input} → ${output}`,
    `Measured by: ${metric}`,
    `First experiment: ${task}`,
    "Pin commits, inputs and hardware. Attach commands, raw timings, correctness checks and an independent rerun.",
    repo === "" ? "" : `Source: https://github.com/${repo}`,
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
    id: "question",
    label: "Ask a question",
    title: "Question",
    ask: ["What I want to understand or change:"],
  },
] as const

export function waysIn(id: StationId) {
  const { name, metric, task } = station(id)
  return WAYS_IN.map((way) => {
    const body = [
      `**${name}** · measured by ${metric}`,
      `> ${task}`,
      ...way.ask.map((line) => `**${line}**\n`),
    ].join("\n\n")
    const query = new URLSearchParams({ title: `[${id}] ${way.title}`, body })
    return { id: way.id, label: way.label, href: `${ISSUES}/new?${query.toString()}` }
  })
}
