import type { Color, Object3D } from "three"
import type { Outline } from "./framing"

export interface Paint {
  ink: Color
  line: Color
  ground: Color
}

/** Something the stage can draw: a figure, a prop or a handful of rubble. */
export interface Scene {
  object: Object3D
  /** Length at 60 frames a second, or null when it never ends. */
  frames: number | null
  /** Its edges through the whole replay, for the camera to fit. Scenery without an edge has none. */
  outline?: Outline
  /** Where the camera starts, and the point it looks at. With an outline only the direction counts. */
  eye: readonly [number, number, number]
  target: readonly [number, number, number]
  /** Put one version on the stage at one moment. Called again for each half of a comparison. */
  show: (version: number, frame: number, seconds: number) => void
  /** How far the subject has travelled, so the camera can keep up. */
  travel?: (frame: number) => readonly [number, number, number]
  /** One line of measurements for each version, when they are taken in the page. */
  measure?: readonly (readonly number[])[]
  inspect?: (on: boolean) => void
  level?: (index: number) => void
  paint?: (paint: Paint) => void
}
