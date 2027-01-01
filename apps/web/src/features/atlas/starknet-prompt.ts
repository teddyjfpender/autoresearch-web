import { handIn, list, rules, SITE, writePrompt } from "@/features/console/prompt"
import {
  bestOf,
  changeText,
  describe,
  describeGas,
  seriesOf,
  statusOf,
  valueAt,
} from "@/features/live/runs-data"
import type { StationProgress } from "@/lib/stack-manifest"
import { station, waysIn } from "@/lib/station"

/** Every run on one class of hardware, with its interval and its paired change. */
function runsOn(series: StationProgress) {
  const { label = "", rounds = [], history, note } = series
  const { spread, samples } = history ?? {}
  if (history?.each !== undefined)
    return `### ${label}: ${history.title.toLowerCase()}\n${list(
      rounds.map(
        (run, index) =>
          `${run.name}, ${index === 0 && history.start !== undefined ? "the starting point" : `${run.at ?? ""} UTC`}: mean ${String(valueAt(series, index))}, median ${String(run.gas?.median)}, 95th percentile ${String(run.gas?.p95)}. ${describeGas(run, history)}`,
      ),
    )}`
  return `### ${label}\n${list(
    rounds.map((run, index) =>
      [
        `${run.name}, ${run.at ?? ""} UTC, ${(run.by ?? []).map((login) => `@${login}`).join(", ")}: ${String(valueAt(series, index))} s (${String(spread?.low[index])} to ${String(spread?.high[index])})`,
        run.versus === undefined
          ? "first run"
          : `${changeText(run.versus.percent)} against ${run.versus.name}`,
        statusOf(run),
        describe(run, samples?.values[index]?.length ?? 0),
      ].join("; "),
    ),
  )}\n${note}`
}

/** What there is to beat on each class of hardware. */
function targets(all: readonly StationProgress[]) {
  return list(
    all.map((series) => {
      const { rounds = [], history } = series
      if (history?.each !== undefined)
        return `${series.label ?? ""}: under ${String(valueAt(series, rounds.length - 1))} ${history.unit} per ${history.each}.`
      const { run, value } = bestOf(series)
      return `${series.label ?? ""}: under ${value.toFixed(2)} s, set by ${run?.name ?? ""}${run?.diagnostic === true ? " (a diagnostic timing)" : ""}.`
    }),
  )
}

/** Everything an agent needs to start on a station, in one message. */
export function starknetPrompt(id: string, progress: StationProgress | undefined) {
  const { name, role, input, output, metric, task, repo, implementations } = station(id)
  const { rounds = [], history, note = "", label, runs } = progress ?? {}
  const all = progress === undefined || label === undefined ? [] : seriesOf(progress)
  const gas = history?.each !== undefined
  const sources = [
    ...(implementations.length > 0 || repo === "" ? [] : [`https://github.com/${repo}`]),
    ...implementations.map((item) => `${item.name}: ${item.href}`),
  ]
  return writePrompt(
    `You are working on "${name}", one part of an open effort to prove Starknet blocks faster. The work is open research at ${SITE}/starknet/${id}.`,
    {
      Goal: `${role}\nInput: ${input}. Output: ${output}.\nMeasured by: ${metric}`,
      "First experiment": task,
      "Next target":
        all.length === 0
          ? ""
          : gas
            ? `Lower the mean without changing any result.\n${targets(all)}\nGas is exact, so one run is enough. Compare ${history.each} by ${history.each}, and list every one that got dearer.`
            : `Beat the best on the same hardware. All 15 blocks must give a root that the independent verifier accepts.\n${targets(all)}\nThe same 15 blocks are in every run, so compare block by block, by block number. The 95% interval of that paired change must leave out zero.`,
      "Runs so far":
        history === undefined
          ? "Nothing yet. Your first job is a baseline."
          : gas
            ? `In ${history.unit}. ${note}\n\n${all.map(runsOn).join("\n\n")}`
            : all.length > 0
              ? `${history.title}, in ${history.unit}, then the ${history.spread?.label ?? ""}. That interval is about small and large blocks, not run-to-run noise.\n\n${all.map(runsOn).join("\n\n")}`
              : `${history.title}, in ${history.unit}, by time (UTC):\n${list(
                  rounds.map(
                    (round, index) =>
                      `${String(history.points[index]?.[0])}, ${String(history.points[index]?.[1])} ${history.unit}, ${round.name}: ${round.change}`,
                  ),
                )}\n${note}${runs === undefined ? "" : `\nThese pull requests are in https://github.com/${runs}, not in the source below.`}`,
      "Public source":
        sources.length === 0 ? "None is public yet. Ask before you start." : list(sources),
      Files: list([
        `${SITE}/starknet.json (this station is "${id}"${gas ? ", with the first series in the entry itself and the others under more" : all.length === 0 ? "" : ", one card in the entry itself and two cards under more. In each, history.samples.values has one list of times for each run, in the order of the block numbers in history.samples.blocks"})`,
        ...(gas
          ? [`https://github.com/${repo}/blob/main/bench/README.md (how to run it again)`]
          : []),
      ]),
      Rules: rules("commits, inputs and hardware", "time and memory"),
      "Hand in": handIn(
        "A short report with commands, raw timings, correctness checks and how someone else can rerun it.",
        waysIn(id)[0]?.href,
      ),
    },
  )
}
