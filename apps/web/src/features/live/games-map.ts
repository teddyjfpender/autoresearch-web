import manifest from "../../../public/games.json"
import type { MapSpec } from "@/features/console/map-spec"

export const GAMES_MAP: MapSpec = {
  title: "Gaming",
  manifest,
  start: "daylight",
  caption:
    "Open a station to see it live. The red line follows one frame, from a key press to the screen.",
  view: { top: -46, height: 420 },
  positions: {
    controls: [58, 136],
    tick: [214, 136],
    contact: [370, 136],
    pose: [526, 136],
    daylight: [682, 136],
    frame: [838, 136],
    crowd: [330, 10],
    replay: [460, 10],
    trees: [682, 62],
    grass: [752, 10],
    buildings: [838, 10],
    rubble: [214, 242],
    camera: [90, 242],
    hands: [680, 242],
    swing: [824, 242],
    blast: [320, 330],
    muzzle: [450, 330],
    trail: [580, 330],
  },
  rails: [
    { line: "Servers", d: "M214 136V46Q214 10 250 10H460" },
    { line: "World", d: "M682 136V46Q682 10 718 10H838" },
    { line: "Characters", d: "M526 136V206Q526 242 562 242H824" },
    { line: "Effects", d: "M214 242V294Q214 330 250 330H580" },
    { line: "Physics in Blood", d: "M370 136V206Q370 242 334 242H90" },
    { line: "Input to frame", d: "M58 136H838" },
  ],
  interchanges: ["tick", "contact", "pose", "daylight", "rubble"],
  labels: { contact: "left", pose: "right", trees: "right", rubble: "right" },
  notes: [
    [250, -14, "SERVERS"],
    [718, -14, "WORLD"],
    [76, 218, "PHYSICS IN BLOOD"],
    [744, 218, "CHARACTERS"],
    [250, 306, "EFFECTS"],
  ],
}
