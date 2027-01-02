import { loadGrains } from "./grains"
import { loadGrass } from "./grass"
import { loadModel } from "./model"
import { warmPack } from "./pack"
import { loadRubble } from "./rubble"
import type { Scene } from "./scene"

/** What stands on the stage at each station. */
export function loadScene(id: string, seed: number): Promise<Scene> {
  switch (id) {
    case "rubble":
      return loadRubble(seed)
    case "trees":
      return loadModel("pine", 3, [11.5, 5.4, 15], [0, 4.1, 0])
    case "buildings":
      return loadModel("cottage", 1, [9.5, 3.4, -8.5], [0, 1.4, 0])
    case "grains":
      return loadGrains()
    case "grass":
      return loadGrass()
    default:
      return Promise.reject(new Error(`Nothing to draw at ${id}`))
  }
}

const FILES: Readonly<Record<string, readonly string[]>> = {
  rubble: ["debris"],
  trees: ["pine"],
  buildings: ["cottage"],
}
/** Fetches what a station draws, for when it looks likely to be opened. */
export function warmScene(id: string) {
  for (const name of FILES[id] ?? []) warmPack(`/games/${name}.bin`)
}
