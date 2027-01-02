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

const count = (value: number) => value.toLocaleString("en-GB")

/** What every change to the code did together, in percent. A change of tools is left out. */
export const codeChange = ({ rounds = [] }: StationProgress) =>
  (rounds.reduce((total, { gas }) => total * (1 + (gas?.versus?.percent ?? 0) / 100), 1) - 1) * 100

/** A small share keeps more decimals, so it never reads as nothing. */
export const share = (value: number) =>
  `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(Math.abs(value) < 0.01 && value !== 0 ? 3 : Math.abs(value) < 0.1 ? 2 : 1)}%`

/** What one change did to the gas, call by call. */
export function describeGas({ change, gas }: Run, history: StationProgress["history"]) {
  const { each = "call", against = "", tools } = history ?? {}
  if (gas?.retooled !== undefined) {
    const { percent, cheaper, dearer, of, prices, compiler } = gas.retooled
    const parts =
      prices === undefined || compiler === undefined
        ? ""
        : ` Starknet prices and test accounting give ${share(prices)}, then the compiler ${share(compiler)}.`
    return `${change} No code changed, so the ${share(percent)} is from the tools.${parts} ${cheaper === 0 ? "None" : count(cheaper)} of ${count(of)} ${each}s got cheaper, ${count(dearer)} dearer.`
  }
  if (gas?.versus === undefined) return change
  const { percent, cheaper, dearer, of } = gas.versus
  if (cheaper + dearer === 0) return `${change} No ${each} here changed.`
  const by = `${share(Math.abs(percent)).slice(1)} ${percent < 0 ? "less" : "more"} gas than ${against}${tools === undefined ? "" : ", on the same tools"}`
  return `${change} ${by}: ${count(cheaper)} of ${count(of)} ${each}s got cheaper, ${dearer === 0 ? "none" : count(dearer)} dearer.`
}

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
