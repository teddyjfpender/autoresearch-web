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
}
