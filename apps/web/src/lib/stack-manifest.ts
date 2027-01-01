/** A measured change and its interval. Negative is faster. */
export interface Change {
  value: number
  low: number
  high: number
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
      versus?: { percent: number; cheaper: number; dearer: number; of: number }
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
  progress?: Readonly<Record<string, StationProgress>>
}
