/** A measured change and its interval. Negative is faster. */
export interface Change {
  value: number
  low: number
  high: number
}

/** A middle value, then its low and high. A count has the value alone. */
export type Spread = readonly number[]

/** One implementation measured on named workloads, run by run, beside a baseline or another one. */
export interface Race {
  id: string
  /** The implementation that was measured, such as C. */
  by: string
  /** What was measured, such as Time. */
  label: string
  title: string
  /** What to call all the workloads at once, and one of them. */
  all?: string
  each: string
  /** All workloads at once: as times as fast as the baseline, as a share of it, or in their own unit. */
  scale: string
  unit: string
  /** True where the first workload leads, and the others only stand beside it. */
  lead?: boolean
  /** True for one run over many workloads, which makes no line through time. */
  snapshot?: boolean
  /** StarkWare's public code. Without one, `alone` says so. */
  baseline?: { name: string; version: string; full: string }
  alone?: string
  /** Another implementation in the same runs. It is never the baseline. */
  peer?: string
  /** The machine in short, for the chart. */
  on: string
  machine: string
  build: string
  clock: string
  note: string
  /** What the low and high of each ratio are. */
  interval?: string
  /** What would add the next run, where there is one so far. */
  next?: string
  /** What was never recorded, and how to record it. */
  missing?: string
  /** How to run it again. */
  again?: string
  workloads: readonly string[]
  /** Oldest first. Each list is in the order of `workloads`. */
  runs: readonly {
    name: string
    words?: string
    /** When its commit was made, in UTC. */
    at: string
    by: readonly string[]
    commit?: string
    /** The page that holds the result. */
    source: string
    /** True for the same build, measured again. */
    repeat?: boolean
    ours: readonly (Spread | null)[]
    theirs?: readonly Spread[]
    /** How many times as much the other side needs, with its interval. Above 1 is less for ours. */
    times?: readonly Spread[]
    /** All workloads added up, for both sides. */
    total?: readonly Spread[]
    totalTimes?: Spread
  }[]
}

/** One thing measured on the same work over several versions of a station, with no outside baseline. */
export interface Gauge {
  id: string
  /** The side of the station it belongs to, such as Speed or Memory. */
  by: string
  label: string
  title: string
  unit: string
  better: string
  /** The machine, for the chart. */
  on: string
  note: string
  /** What the line and the broken line beside it are, where there are two. */
  names?: readonly string[]
  /** Oldest first. */
  runs: readonly {
    name: string
    words: string
    /** When it was recorded, in UTC. */
    at: string
    value: Spread
    /** The broken line. */
    beside?: Spread
    samples?: readonly number[]
    /** What the code before it gave, measured beside it. */
    against?: number
    /** True where the two cannot be told apart. */
    unclear?: boolean
    /** Whether the change is in the node: Starting point, Same code, Merged or Not merged. */
    state: string
  }[]
}

/** Something that must hold, and whether it did. */
export interface Check {
  name: string
  /** Empty where it was never tried. */
  at: string
  size: string
  result: string
  words: string
}

/** An exact change in gas, in percent, and how many calls or tests moved each way. */
interface GasChange {
  percent: number
  cheaper: number
  dearer: number
  of: number
}

/** What has changed at a station so far, and how it was measured. */
export interface StationProgress {
  /** Names the hardware, where one station has more than one series. */
  id?: string
  /** What was measured on, where one station has more than one series. */
  label?: string
  /** Series that must not share a line with this one, such as other hardware. */
  more?: readonly StationProgress[]
  /** Oldest first. Each entry is one improvement on the entry before it. */
  rounds?: readonly {
    name: string
    change: string
    /** The point of `history` it stands for. */ at?: string
    /** GitHub logins. */
    by?: readonly string[]
    /** False while the pull request that reports it is open. */
    verified?: boolean
    /** True where the record calls its own timing diagnostic. */
    diagnostic?: boolean
    /** Every timing of each block that was timed more than once. All the others were timed once. */
    again?: readonly { block: number; times: readonly number[] }[]
    /** Against the best verified run before it on the same hardware, over the same blocks. */
    versus?: { name: string; faster: number; blocks: number; seconds: Change; percent: Change }
    /** Gas across calls, in the unit of `history`. It is exact, so there is no interval to give. */
    gas?: {
      median: number
      p95: number
      /** Against what `history.against` names, over the same calls. */
      versus?: GasChange
      /**
       * In place of `versus` where the same code was measured again on other tools. It is then no change
       * to the code. Where known, it is split into prices with test accounting, and then the compiler.
       */
      retooled?: GasChange & { prices?: number; compiler?: number }
    }
  }[]
  /** The page renders this station live, in every round. */
  live?: boolean
  /** One measurement through time, with a line for each round. */
  chart?: {
    title: string
    unit: string
    /** What the zero line stands for. */
    zero?: string
    /** A range worth marking: from, to and its name. */
    band?: readonly (number | string)[]
  }
  /** Levels of detail, nearest first. */
  levels?: readonly string[]
  /** One measurement of dated versions, or of one run in seconds. Each point is its time, then a value for each name. */
  history?: {
    title: string
    unit: string
    names: readonly string[]
    /** "seconds" for one run, or "runs" to give every run an equal step. Otherwise by date. */
    axis?: string
    /** Where gas was measured: what each value is the mean of, and what a run is compared with. */
    each?: string
    against?: string
    /** What each point was measured with. The line stops where this changes, and starts again. */
    tools?: readonly string[]
    /** What to call the first point where it stands for a version without a date. */
    start?: string
    /** How exactly to read its values out. */
    decimals?: number
    points: readonly (readonly (string | number)[])[]
    /** An interval around the first line, one low and one high for each point. */
    spread?: { label: string; low: readonly number[]; high: readonly number[] }
    /** What each point of the first line is the mean of: one list a point, each in the order of `blocks`. */
    samples?: {
      label: string
      /** Ethereum block numbers, or the names of workloads. */
      blocks: readonly (number | string)[]
      values: readonly (readonly number[])[]
    }
  }
  /** Implementations that race each other, with a series for each thing that was measured. */
  races?: readonly Race[]
  /** Every side of a station that is more than one number, and what was checked. */
  gauges?: readonly Gauge[]
  checks?: readonly Check[]
  /** Where every sample behind `races` is: by id, then run, workload and side. */
  samples?: string
  note: string
  /** The public repository that holds the runs, where that is not the station's own source. */
  runs?: string
}

/** The stations of one map and the lines that join them, as published at /<map>.json. */
export interface StackManifest {
  objective: string
  status: string
  /** A station can be on two lines. The later one is its own, where lists show it. */
  tracks: readonly { name: string; color: string; steps: readonly string[] }[]
  /** Name, status, public source, role, metric and first experiment. */
  nodes: Readonly<Record<string, readonly string[]>>
  interfaces: Readonly<Record<string, { input: string; output: string }>>
  /** Versions of one station that race each other, with the public source of each. */
  implementations?: Readonly<Record<string, Readonly<Record<string, string>>>>
  /** A page on this site that explains a station: what to call the link, and its address. */
  guides?: Readonly<Record<string, { label: string; href: string }>>
  /** What has to hold before a proof station is done. Each of these stations is measured by what is open. */
  finish?: Readonly<Record<string, readonly string[]>>
  progress?: Readonly<Record<string, StationProgress>>
}
