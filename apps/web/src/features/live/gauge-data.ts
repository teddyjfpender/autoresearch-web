import { list } from "@/features/console/prompt"
import type { Check, Gauge } from "@/lib/stack-manifest"

/** No part of a unit from a hundred up, where it says nothing. */
const figure = (value: number) =>
  value.toLocaleString("en-GB", value >= 100 ? { maximumFractionDigits: 0 } : undefined)

export const inUnit = ({ unit }: Gauge, value = 0) => `${figure(value)} ${unit}`

export const rangeOf = ([, low, high]: readonly number[]) =>
  low === undefined || high === undefined ? "" : `${figure(low)}–${figure(high)}`

/** What a run did against the code that was measured beside it. Nothing, where none was. */
export function changeOf(run: Gauge["runs"][number]) {
  if (run.state === "Starting point" || run.state === "Same code") return ""
  if (run.against === undefined) return "Not paired"
  if (run.unclear === true) return "Not clear"
  const change = ((run.value[0] ?? 0) / run.against - 1) * 100
  return `${change < 0 ? "−" : "+"}${Math.abs(change).toFixed(Math.abs(change) < 10 ? 1 : 0)}%`
}

/** One measurement in words, run by run. */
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

/** Every measurement of a station, for an agent. */
export const gaugesText = (gauges: readonly Gauge[]) =>
  `Compare only inside one series. Different machines, loads and settings never share one.\n\n${gauges.map(gaugeText).join("\n\n")}`

/** Every check of a station, for an agent. */
export const checksText = (checks: readonly Check[]) =>
  list(
    checks.map(
      (check) =>
        `${[check.name, check.at, check.size].filter(Boolean).join(", ")}: ${check.result}. ${check.words}`,
    ),
  )
