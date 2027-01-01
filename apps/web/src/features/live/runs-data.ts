import type { Change, StationProgress } from "@/lib/stack-manifest"

export type Run = NonNullable<StationProgress["rounds"]>[number]

/** Only a verified run that its own record qualifies counts as a result. */
export const counts = ({ verified, diagnostic }: Run) => verified !== false && diagnostic !== true
export const statusOf = ({ verified, diagnostic }: Run) =>
  verified === false ? "Open PR" : diagnostic === true ? "Diagnostic" : "Verified"

/** Every series of a station, one for each class of hardware. */
export const seriesOf = (progress: StationProgress) => [progress, ...(progress.more ?? [])]

export const valueAt = ({ history }: StationProgress, index: number) =>
  Number(history?.points[index]?.[1])

/** The fastest run that is verified. One from an open pull request never sets the record. */
export function bestOf(series: StationProgress) {
  const at = (series.rounds ?? []).reduce(
    (best, { verified }, index) =>
      verified !== false && !(valueAt(series, best) <= valueAt(series, index)) ? index : best,
    -1,
  )
  return { run: series.rounds?.[at], value: valueAt(series, at) }
}

export const signed = (value: number) => `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(1)}`

export const clear = ({ low, high }: Change) => low > 0 || high < 0
export const changeText = ({ value, low, high }: Change) =>
  `${signed(value)}% (${signed(low)} to ${signed(high)})`

/** What one run changed, how it compares block by block, and how often it was timed. */
export function describe({ change, versus, again = [] }: Run, blocks: number) {
  const compared =
    versus === undefined
      ? ""
      : ` ${versus.percent.value < 0 ? "Faster" : "Slower"} than ${versus.name} on ${String(versus.percent.value < 0 ? versus.faster : versus.blocks - versus.faster)} of ${String(versus.blocks)} blocks${clear(versus.percent) ? "" : ", so no clear change"}.`
  const timed =
    again.length === 0
      ? " One run of each block."
      : ` ${String(again.length)} of the ${String(blocks)} blocks were timed twice, the rest once.`
  return `${change}${compared}${timed}`
}
