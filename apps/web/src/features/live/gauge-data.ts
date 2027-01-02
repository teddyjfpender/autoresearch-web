import type { Gauge } from "@/lib/stack-manifest"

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
