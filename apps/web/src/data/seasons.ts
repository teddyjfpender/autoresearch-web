/**
 * Seasons are the unit the patches belong to: each season gets one patch (to be replaced by
 * designed artwork). A few missions may also carry their own patch; list them here.
 */
export const SEASONS = [{ id: "s01", number: 1, name: "Season 01", year: 2026 }] as const

export type Season = (typeof SEASONS)[number]

/** The season currently running. */
export const CURRENT_SEASON: Season = SEASONS[0]

/** Missions with a patch of their own, by slug or group key. Empty until artwork exists. */
export const MISSION_PATCHES: ReadonlySet<string> = new Set<string>()
