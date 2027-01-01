import { handIn, list, rules, SITE, writePrompt } from "@/features/console/prompt"
import type { StationProgress } from "@/lib/stack-manifest"
import { station, waysIn } from "@/lib/station"

/** Everything an agent needs to start on a station, in one message. */
export function starknetPrompt(id: string, progress: StationProgress | undefined) {
  const { name, role, input, output, metric, task, repo, implementations } = station(id)
  const { rounds = [], history, note = "", runs } = progress ?? {}
  const sources = [
    ...(implementations.length > 0 || repo === "" ? [] : [`https://github.com/${repo}`]),
    ...implementations.map((item) => `${item.name}: ${item.href}`),
  ]
  return writePrompt(
    `You are working on "${name}", one part of an open effort to prove Starknet blocks faster. The work is open research at ${SITE}/starknet/${id}.`,
    {
      Goal: `${role}\nInput: ${input}. Output: ${output}.\nMeasured by: ${metric}`,
      "First experiment": task,
      "Runs so far":
        history === undefined
          ? "Nothing yet. Your first job is a baseline."
          : `${history.title}, in ${history.unit}, by time (UTC):\n${list(
              rounds.map(
                (round, index) =>
                  `${String(history.points[index]?.[0])}, ${String(history.points[index]?.[1])} ${history.unit}, ${round.name}: ${round.change}`,
              ),
            )}\n${note}${runs === undefined ? "" : `\nThese pull requests are in https://github.com/${runs}, not in the source below.`}`,
      "Public source":
        sources.length === 0 ? "None is public yet. Ask before you start." : list(sources),
      Files: list([`${SITE}/starknet.json (this station is "${id}")`]),
      Rules: rules("commits, inputs and hardware", "time and memory"),
      "Hand in": handIn(
        "A short report with commands, raw timings, correctness checks and how someone else can rerun it.",
        waysIn(id)[0]?.href,
      ),
    },
  )
}
