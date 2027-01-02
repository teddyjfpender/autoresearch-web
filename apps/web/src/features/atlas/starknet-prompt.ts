import { handIn, list, PROOF_RULES, rules, SITE, writePrompt } from "@/features/console/prompt"
import {
  bestOf,
  changeText,
  codeChange,
  describe,
  describeGas,
  seriesOf,
  share,
  statusOf,
  valueAt,
} from "@/features/live/runs-data"
import { changeOf, inUnit, rangeOf } from "@/features/live/gauge-data"
import { headline } from "@/features/live/race-data"
import type { Gauge, Race, Spread, StationProgress } from "@/lib/stack-manifest"
import { station, waysIn } from "@/lib/station"

/** Every run on one class of hardware, with its interval and its paired change. */
function runsOn(series: StationProgress) {
  const { label = "", rounds = [], history, note } = series
  const { spread, samples } = history ?? {}
  if (history?.each !== undefined)
    return `### ${label}: ${history.title.toLowerCase()}\n${list(
      rounds.map(
        (run, index) =>
          `${run.name}, ${index === 0 && history.start !== undefined ? "the starting point" : `${run.at ?? ""} UTC`}${history.tools === undefined ? "" : `, on ${history.tools[index] ?? ""}`}: mean ${String(valueAt(series, index))}, median ${String(run.gas?.median)}, 95th percentile ${String(run.gas?.p95)}. ${describeGas(run, history)}`,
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
        return `${series.label ?? ""}: under ${String(valueAt(series, rounds.length - 1))} ${history.unit} per ${history.each}${history.tools === undefined ? "" : `, on ${history.tools.at(-1) ?? ""}. Code changes so far, against the baseline: ${codeChange(series) === 0 ? "none" : share(codeChange(series))}`}.`
      const { run, value } = bestOf(series)
      return `${series.label ?? ""}: under ${value.toFixed(2)} s, set by ${run?.name ?? ""}${run?.diagnostic === true ? " (a diagnostic timing)" : ""}.`
    }),
  )
}

const spreadText = ([value = 0, low, high]: Spread) =>
  `${String(value)}${low === undefined || high === undefined ? "" : ` (${String(low)} to ${String(high)})`}`

/** One series with its baseline, machine and limits, then every workload of every run. */
function raceText(race: Race) {
  const { by, label, title, unit, baseline, alone = "", peer, workloads, runs } = race
  const line = (run: Race["runs"][number], workload: number) => {
    const ours = run.ours[workload]
    const theirs = run.theirs?.[workload]
    const times = run.times?.[workload]
    if (ours === null || ours === undefined) return []
    return [
      `${workloads[workload] ?? ""} ${spreadText(ours)}${theirs === undefined ? "" : ` against ${spreadText(theirs)}`}${times === undefined ? "" : `, ratio ${spreadText(times)}`}`,
    ]
  }
  const many = runs.length > 12
  const named = runs.map((run) =>
    `${run.name}, ${run.at} UTC${run.commit === undefined ? "" : `, ${run.commit.slice(0, 10)}`}${run.words === undefined ? "" : `. ${run.words}`}`.replace(
      /\.$/,
      "",
    ),
  )
  const rows =
    race.snapshot === true
      ? [
          `${named[0] ?? ""}: ${String(workloads.length)} workloads, each in starknet.json. ${headlineText(race)}`,
        ]
      : runs.flatMap((run, at) =>
          many && at > 0 && at < runs.length - 1
            ? []
            : [`${named[at] ?? ""}: ${workloads.flatMap((_, item) => line(run, item)).join("; ")}`],
        )
  return [
    `### ${by}, ${label.toLowerCase()}: ${title}`,
    `In ${unit === "M" ? "millions" : unit}. ${baseline === undefined ? alone : `Baseline: ${baseline.full}.`}${peer === undefined ? "" : " The other side is C in the same run, which is not the baseline."}`,
    race.interval === undefined ? "" : `After each ratio: the ${race.interval}.`,
    `Machine: ${race.machine}. Build: ${race.build}.`,
    `${race.clock} ${race.note}`,
    list(rows),
    many ? `The ${String(runs.length - 2)} runs between them are in starknet.json.` : "",
    race.again === undefined ? "" : `Run it again: ${race.again}`,
    race.next ?? "",
    race.missing === undefined ? "" : `Missing: ${race.missing}`,
  ]
    .filter((part) => part !== "")
    .join("\n")
}
function headlineText(race: Race) {
  const now = headline(race)
  return now === null ? "" : `${now.of} ${now.value} ${now.means}`.trim()
}

/** One measurement of the node, run by run. */
function gaugeText(gauge: Gauge) {
  const { by, label, title, better, on, note, names, runs } = gauge
  return [
    `### ${by}, ${label.toLowerCase()}: ${title}`,
    `${better === "higher" ? "Higher" : "Lower"} is better. ${on}. ${note}`,
    list(
      runs.map((run) =>
        [
          `${run.name}, ${run.at} UTC: ${inUnit(gauge, run.value[0])}`,
          rangeOf(run.value) === "" ? "" : ` (${rangeOf(run.value)})`,
          run.beside === undefined ? "" : `, ${names?.[1] ?? ""} ${inUnit(gauge, run.beside[0])}`,
          `. ${[changeOf(run), run.state].filter(Boolean).join(", ")}. ${run.words}`,
        ].join(""),
      ),
    ),
  ].join("\n")
}

/** Everything an agent needs to start on a station, in one message. */
export function starknetPrompt(id: string, progress: StationProgress | undefined) {
  const { name, role, input, output, metric, task, repo, implementations, finish } = station(id)
  const {
    rounds = [],
    history,
    note = "",
    label,
    runs,
    races = [],
    samples,
    gauges = [],
    checks = [],
  } = progress ?? {}
  const all = progress === undefined || label === undefined ? [] : seriesOf(progress)
  const gas = history?.each !== undefined
  const proof = finish.length > 0
  const sources = [
    ...(implementations.length > 0 || repo === "" ? [] : [`https://github.com/${repo}`]),
    ...implementations.map((item) => `${item.name}: ${item.href}`),
  ]
  return writePrompt(
    `You are working on "${name}", one part of an open effort to prove Starknet blocks faster. The work is open research at ${SITE}/starknet/${id}.`,
    {
      Goal: `${role}\nInput: ${input}. Output: ${output}.\nMeasured by: ${metric}`,
      "Finished means": proof ? list(finish) : "",
      "First experiment": task,
      "Next target":
        gauges.length > 0
          ? "Include more transfers or app calls each second, without losing on delay, memory, storage, recovery or a check. Report every one of them, also those that got worse. Keep three rates apart: sent, accepted and included. Only included counts. Run the code before and after your change in turns on the same machine, at least four times each."
          : races.length > 0
            ? "Improve one workload in time or memory, without changing any result. Time the baseline beside it in the same session, and report every workload, also those that got worse. A change counts where the 95% interval of its ratio leaves out 1. Where a public baseline is missing, recording it is the best first step."
            : all.length === 0
              ? proof && history !== undefined
                ? `Fewer than ${String(history.points.at(-1)?.[1])} ${history.unit}, with the same gate and programs. The goal is 0.`
                : ""
              : gas
                ? `Lower the mean without changing any result.\n${targets(all)}\nGas is exact, so one run is enough. Compare ${history.each} by ${history.each}, and list every one that got dearer.${history.tools === undefined ? "" : " Measure the code before and after your change on the same tools. A move to other tools is never a change to the library."}`
                : `Beat the best on the same hardware. All 15 blocks must give a root that the independent verifier accepts.\n${targets(all)}\nThe same 15 blocks are in every run, so compare block by block, by block number. The 95% interval of that paired change must leave out zero.`,
      "Runs so far":
        gauges.length > 0
          ? `Compare only inside one series. Different machines, loads and settings never share one.\n\n${gauges.map(gaugeText).join("\n\n")}`
          : races.length > 0
            ? `Each value is a median, then the middle half of its samples, or the smallest and largest where there are fewer than six. The ratio is the other side divided by ours, so above 1 ours needs less. Each series says what the interval of its ratios is. Compare only inside one series: machines and builds differ between them.\n\n${races.map(raceText).join("\n\n")}`
            : history === undefined
              ? `Nothing yet. Your first job is a baseline. ${note}`.trim()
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
      "What was checked": list(
        checks.map(
          (check) =>
            `${[check.name, check.at, check.size].filter(Boolean).join(", ")}: ${check.result}. ${check.words}`,
        ),
      ),
      "Public source":
        sources.length === 0 ? "None is public yet. Ask before you start." : list(sources),
      Files: list([
        `${SITE}/starknet.json (this station is "${id}"${gauges.length > 0 ? ", with its series under progress.gauges" : races.length > 0 ? ", with its series under progress.races" : gas ? ", with the first series in the entry itself and the others under more" : all.length === 0 ? "" : ", one card in the entry itself and two cards under more. In each, history.samples.values has one list of times for each run, in the order of the block numbers in history.samples.blocks"})`,
        ...(gas
          ? [`https://github.com/${repo}/blob/main/bench/README.md (how to run it again)`]
          : []),
        ...(proof && history !== undefined
          ? [
              `https://github.com/${repo}/blob/main/docs/spec/release-status.md (what is open by category, and how to run the gate)`,
            ]
          : []),
        ...(samples === undefined
          ? []
          : [
              `${SITE}${samples} (every sample: by series id, then run, workload and side, in the order of starknet.json)`,
            ]),
      ]),
      Rules: proof ? PROOF_RULES : rules("commits, inputs and hardware", "time and memory"),
      "Hand in": handIn(
        proof
          ? "A short report with the exact statements you proved, the axioms each one uses, the count before and after, what is still open, and the commands that check it."
          : "A short report with commands, raw timings, correctness checks and how someone else can rerun it.",
        waysIn(id)[0]?.href,
      ),
    },
  )
}
