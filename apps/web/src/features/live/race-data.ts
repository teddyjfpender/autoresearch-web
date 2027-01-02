import type { Race, Spread } from "@/lib/stack-manifest"

export type RaceRun = Race["runs"][number]

/** Two figures after the point at most, and fewer as the value grows. */
const figure = (value: number, digits = value >= 100 ? 0 : value >= 10 ? 1 : 2) =>
  value.toLocaleString("en-GB", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
export const inUnit = ({ unit }: Race, value: number) =>
  `${figure(value, unit === "MiB" ? 1 : undefined)} ${unit}`
const asTimes = (value: number) => `${value.toFixed(value >= 10 ? 1 : 2)}×`
const asShare = (value: number) => `${value.toFixed(value >= 100 ? 0 : 1)}%`

/** Less is less time for some, and less memory or fewer instructions for others. */
const isTime = ({ unit }: Race) => unit !== "MiB" && unit !== "M"
const shareOf = (times: Spread) => times.map((value) => 100 / value).toSorted((a, b) => a - b)
const middle = ([value = 0]: Spread) => value
export const lowOf = (spread: Spread) => spread[1] ?? middle(spread)
export const highOf = (spread: Spread) => spread[2] ?? middle(spread)

export function medianOf(values: readonly number[]) {
  const sorted = values.toSorted((a, b) => a - b)
  const half = sorted.length / 2
  return ((sorted[Math.ceil(half) - 1] ?? 0) + (sorted[Math.floor(half)] ?? 0)) / 2
}

/** How a value reads where all workloads stand together. */
export const read = (race: Race, value: number) =>
  race.scale === "speed"
    ? asTimes(value)
    : race.scale === "share"
      ? asShare(value)
      : inUnit(race, value)

/** One workload in one run, on the scale that all of them share. */
export function onScale({ scale }: Race, run: RaceRun, workload: number) {
  const times = run.times?.[workload]
  const ours = run.ours[workload]
  if (scale !== "plain")
    return times === undefined ? null : middle(scale === "speed" ? times : shareOf(times))
  return ours === null || ours === undefined ? null : middle(ours)
}

const known = (values: readonly (number | null)[]) => values.filter((value) => value !== null)

/** One run over all its workloads: the middle one, the lowest and the highest. */
export function overall(race: Race, run: RaceRun): Spread {
  const [first] = run.ours
  if (race.lead === true) return first ?? []
  const values = known(race.workloads.map((_, at) => onScale(race, run, at)))
  return [medianOf(values), Math.min(...values), Math.max(...values)]
}

/** The other side over the same workloads. A baseline is 1 or 100%, with its own samples around it. */
export function others(race: Race, { theirs }: RaceRun): Spread | null {
  if (theirs === undefined) return null
  if (race.scale === "plain") return [medianOf(theirs.map(middle))]
  const own = theirs.flatMap((side) => [lowOf(side) / middle(side), highOf(side) / middle(side)])
  const spread =
    race.scale === "speed" ? own.map((part) => 1 / part) : own.map((part) => part * 100)
  return [race.scale === "speed" ? 1 : 100, Math.min(...spread), Math.max(...spread)]
}

export const rival = ({ baseline, peer }: Race) =>
  baseline === undefined ? peer : `${baseline.name} ${baseline.version}`

/** The heading over the last column: what ours is compared with. */
export const versusHead = (race: Race) =>
  race.baseline === undefined
    ? race.peer === undefined
      ? "Baseline"
      : "Beside C"
    : `Against ${race.baseline.name}`

/** How many workloads are better and worse. Where the interval includes no change, it is neither. */
export function verdict(race: Race, { ours, theirs, times }: RaceRun) {
  if (theirs === undefined || times === undefined) return "Not recorded"
  const sure = isTime(race) && times.every((item) => item.length > 1)
  const better = sure
    ? times.filter((item) => lowOf(item) > 1).length
    : theirs.filter((side, at) => middle(ours[at] ?? []) < middle(side)).length
  const worse = sure
    ? times.filter((item) => highOf(item) < 1).length
    : theirs.filter((side, at) => middle(ours[at] ?? []) > middle(side)).length
  return [
    better > 0 ? `${String(better)} ${sure ? "faster" : "lower"}` : "",
    worse > 0 ? `${String(worse)} ${sure ? "slower" : "higher"}` : "",
    better + worse < times.length ? `${String(times.length - better - worse)} not clear` : "",
  ]
    .filter((part) => part !== "")
    .join(", ")
}

/** One workload against the other side: times as fast for a time, and a share for the rest. */
export function against(race: Race, times: Spread | undefined) {
  if (times === undefined) return null
  const values = isTime(race) ? times : shareOf(times)
  /** An interval that holds 1 shows no change, and a time without one cannot show it. */
  const clear = times.length > 1 ? lowOf(times) > 1 || highOf(times) < 1 : !isTime(race)
  const text = isTime(race) ? asTimes : asShare
  const sorted = values.toSorted((a, b) => a - b)
  const interval = times.length > 1 ? `${text(sorted[0] ?? 0)} to ${text(sorted[2] ?? 0)}` : ""
  return { value: text(isTime(race) ? middle(times) : 100 / middle(times)), interval, clear }
}
const INTERVALS: Readonly<Record<string, string>> = {
  "95% interval": ", 95%",
  "middle half of the pairs": ", middle half",
  "smallest and largest pair": ", range",
}
/** The heading over the ratio, with what the two values after it are. */
export const againstHead = (race: Race) =>
  `${isTime(race) ? "Times as fast" : race.baseline === undefined ? "Share of C's" : "Share of Rust's"}${INTERVALS[race.interval ?? ""] ?? ""}`

/** Whether a line that goes up is good news. One workload stands in its own unit, where less is. */
export const better = ({ scale, snapshot }: Race, one: boolean) =>
  scale === "speed" && snapshot !== true && !one ? "Higher is better" : "Lower is better"

/** What one workload is measured in. */
export const measure = ({ unit }: Race) =>
  ({ MiB: "peak memory in MiB", M: "millions of instructions", ns: "ns per step" })[unit] ??
  `time in ${unit}`

/** One run in one figure: what it is of, the figure, and what it stands beside. */
export function headline(race: Race, point = race.runs.length - 1, workload: number | null = null) {
  const run = race.runs[race.snapshot === true ? 0 : point]
  if (run === undefined) return null
  const means = { speed: "as fast as Rust", share: "of Rust's" }[race.scale]
  const beside = (theirs: Spread | null | undefined) =>
    means ??
    (theirs === null || theirs === undefined ? "" : `against C's ${inUnit(race, middle(theirs))}`)
  if (run.total?.[0] !== undefined)
    return {
      of: "In total",
      value:
        race.scale === "speed" && run.totalTimes !== undefined
          ? asTimes(middle(run.totalTimes))
          : inUnit(race, middle(run.total[0])),
      means: beside(run.total[1]),
    }
  const named = race.workloads[workload ?? 0] ?? ""
  if (workload !== null) {
    const value = onScale(race, run, workload)
    return {
      of: race.lead === true ? named : `This ${race.each}`,
      value: value === null ? "None" : read(race, value),
      means: beside(run.theirs?.[workload]),
    }
  }
  return {
    of: race.lead === true ? named : `Middle ${race.each}`,
    value: read(race, middle(overall(race, run))),
    means: beside(others(race, run)),
  }
}
