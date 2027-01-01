/** What has changed at a station so far, and how it was measured. */
export interface StationProgress {
  /** Oldest first. Each entry is one improvement on the entry before it. */
  rounds?: readonly {
    name: string
    change: string
    /** The point of `history` it stands for. */ at?: string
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
    axis?: string
    points: readonly (readonly (string | number)[])[]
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
