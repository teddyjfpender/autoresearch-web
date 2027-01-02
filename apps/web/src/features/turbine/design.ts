/**
 * The turbine design contract, mirrored from `axial.contracts.models` in the
 * axial-turbine-autoresearch repo (schema 1 and 2 share one shape; schema 2 adds stators,
 * counter-rotating rows and shaft groups).
 */

export interface TurbineSection {
  /** 0 = blade root (buried in the hub), 1 = tip. Strictly increasing per row. */
  span: number
  chord_m: number
  /** Chord angle from the machine axis, degrees (0 = axial chord, 90 = tangential). */
  stagger_deg: number
  /** NACA-4 maximum camber, fraction of chord (max-camber position fixed at 0.4 chord). */
  camber: number
  /** NACA-4 maximum thickness, fraction of chord. */
  thickness: number
}

export type TurbineRowKind = "rotor" | "stator"

export interface TurbineRow {
  name: string
  kind: TurbineRowKind
  /** +1 turns about +axis (downstream), -1 counter-rotates, 0 for stators. */
  rotation_sign: -1 | 0 | 1
  blade_count: number
  axial_position_m: number
  azimuth_deg?: number
  pivot_chord_fraction?: number
  pitch_mode?: "fixed" | "variable"
  min_pitch_deg?: number
  max_pitch_deg?: number
  /** Finite trailing-edge thickness, fraction of chord. */
  trailing_edge_fraction?: number
  sections: readonly TurbineSection[]
}

export interface TurbineHubSegment {
  name: string
  start_m: number
  end_m: number
  owner_row?: string | null
  interface?: "sealed_contact"
}

export interface TurbineDesign {
  schema_version?: 1 | 2
  name: string
  pipe_diameter_m?: number
  runner_diameter_m: number
  hub_ratio: number
  tip_clearance_m: number
  inlet_length_m: number
  nose_length_m: number
  duct_length_m: number
  tail_length_m: number
  diffuser_length_m: number
  casing_thickness_m?: number
  centerbody_profile?: "conical" | "ellipsoidal"
  rows: readonly TurbineRow[]
  hub_segments?: readonly TurbineHubSegment[]
  shaft_groups?: Readonly<Record<string, readonly string[]>>
}

/** Model defaults from the source contract. */
export const DESIGN_DEFAULTS = {
  pipe_diameter_m: 0.2032,
  casing_thickness_m: 0.004,
  centerbody_profile: "conical",
  azimuth_deg: 0,
  pivot_chord_fraction: 0.25,
  trailing_edge_fraction: 0.008,
} as const

/** Derived radii, exactly as `Design.casing_radius_m` / `hub_radius_m` and `cad.blade`. */
export function designRadii(design: TurbineDesign) {
  const tip = design.runner_diameter_m / 2
  return {
    pipe: (design.pipe_diameter_m ?? DESIGN_DEFAULTS.pipe_diameter_m) / 2,
    casing: tip + design.tip_clearance_m,
    tip,
    hub: tip * design.hub_ratio,
  }
}
