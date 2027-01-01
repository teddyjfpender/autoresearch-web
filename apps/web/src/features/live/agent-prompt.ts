import { handIn, list, rules, SITE, writePrompt } from "@/features/console/prompt"
import type { StationProgress } from "@/lib/stack-manifest"
import { station, waysIn } from "@/lib/station"
import measures from "../../../public/games/measures.json"

/** What each live station is drawn from, so an agent can start from the same data. */
const FILES: Readonly<Record<string, readonly string[]>> = {
  contact: ["measures.json"],
  hands: ["measures.json"],
  pose: ["measures.json"],
  swing: ["measures.json"],
  rubble: ["kernels.wasm", "debris.bin"],
  grass: ["kernels.wasm"],
  trees: ["pine.bin", "needles.webp"],
  buildings: ["cottage.bin"],
}

const REPLAYS: Readonly<Record<string, readonly (readonly (number | null)[])[]>> = measures

/** Everything an agent needs to start on a station, in one message. */
export function agentPrompt(id: string, progress: StationProgress) {
  const { name, role, input, output, metric, task } = station(id)
  const { rounds = [], history, chart, note } = progress
  const measured = [
    ...(history === undefined
      ? []
      : history.axis === "seconds"
        ? [`- ${history.title}, in ${history.unit}, at 60 Hz: history.points in games.json`]
        : [
            `- ${[history.title, history.unit].filter(Boolean).join(", ")}, by version (UTC): ${history.names.join(", ")}`,
            ...history.points.map((row) => `  - ${row.map(String).join(", ")}`),
          ]),
    ...(chart === undefined
      ? []
      : [
          `- ${chart.title}, in ${chart.unit}, for every frame at 60 Hz`,
          ...(REPLAYS[id] ?? []).map((line, index) => {
            const values = line.filter((value) => value !== null)
            return `  - ${rounds[index]?.name ?? ""}: lowest ${String(Math.min(...values))}, highest ${String(Math.max(...values))}`
          }),
        ]),
  ]
  const files = [
    `${SITE}/games.json (this station is "${id}")`,
    ...(FILES[id] ?? []).map((file) => `${SITE}/games/${file}`),
  ]
  return writePrompt(
    `You are improving "${name}" in Unstable Royale, a game by Unstable Release. The work is open research at ${SITE}/gaming/${id}.`,
    {
      Goal: `${role}\nInput: ${input}. Output: ${output}.\nMeasured by: ${metric}`,
      "First experiment": task,
      "What has been tried, oldest first": list(
        rounds.map((round) => `${round.name}: ${round.change}`),
      ),
      "Measured so far": `${measured.length === 0 ? "Nothing yet. Your first job is a baseline." : measured.join("\n")}\n${note}`,
      Files: `${list(files)}\nIn measures.json, each station lists one line per round, in the order above, with one value per frame. The .bin files are gzip: a 32-bit length, a JSON header, then the arrays it names.\nThe game's source is not public. Build a small standalone version you can run, and say where it differs from the game.`,
      Rules: rules("inputs, seed, camera and clock", "time, triangles or bytes"),
      "Hand in": handIn(
        "A short report with commands, raw results, and before and after from the same view or the same inputs.",
        waysIn(id)[0]?.href,
      ),
    },
  )
}
