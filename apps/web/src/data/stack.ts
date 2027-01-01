import { station } from "@/lib/station"

import manifest from "../../public/starknet.json"

export interface StackChallenge {
  id: string
  name: string
  /** One sentence on what this layer does. */
  role: string
  metric: string
}

export interface StackLine {
  name: string
  color: string
  challenges: readonly StackChallenge[]
}

/** The station whose challenge is already running: Ethereum block proving. */
export const OPEN_STATION = "rv64"

// From the top of the stack down. Within a line, the last step of the route comes first.
const TOP_DOWN = ["Ethereum", "Starknet replay", "Browser", "Execution", "Contracts", "Assurance"]

/** Every layer of the stack on the Starknet map, ending with Hairy Cairo at the base. */
export const STACK: readonly StackLine[] = manifest.tracks
  .toSorted((a, b) => TOP_DOWN.indexOf(a.name) - TOP_DOWN.indexOf(b.name))
  .map((track) => ({
    name: track.name,
    color: track.color,
    challenges: track.steps
      // An interchange is listed once, on its own line.
      .filter((id) => manifest.tracks.findLast((item) => item.steps.includes(id)) === track)
      .toReversed()
      .map((id) => {
        const { name, role, metric } = station(id)
        return { id, name, role: role.replace(/\. .*$/, "."), metric }
      }),
  }))

export const STACK_SIZE = STACK.reduce((sum, line) => sum + line.challenges.length, 0)
