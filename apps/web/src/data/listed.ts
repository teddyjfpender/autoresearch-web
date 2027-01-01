/**
 * The missions the home page, header and footer point to, leading one first. The others are
 * hidden there for now but keep their pages; add a slug here to list it again.
 */
export const LISTED_MISSIONS = ["stwo-ethereum"] as const

export const LEAD_MISSION = LISTED_MISSIONS[0]

export const isListed = (slug: string) => (LISTED_MISSIONS as readonly string[]).includes(slug)
