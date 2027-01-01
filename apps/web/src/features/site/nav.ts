import type { Route } from "next"

import { IBEX_SLUGS } from "@/data/ibex/slugs"
import { QSB_SLUGS } from "@/data/qsb/slugs"
import { STWO_ETHEREUM_SLUGS } from "@/data/stwo-ethereum/slugs"
import { TURBINE_SLUGS } from "@/data/turbine/slugs"
import { routes } from "@/lib/routes"

export interface NavItem {
  id: string
  label: string
  href: Route
}

export interface NavConfig {
  items: NavItem[]
  cta: { label: string; href: Route }
  /** Shown before the section links, e.g. a way back to the landing page. */
  back?: { label: string; href: Route }
}

const section = (id: string, label: string, href: Route): NavItem => ({ id, label, href })

export function landingNav(featuredSlug: string): NavConfig {
  return {
    items: [
      section("stack", "Challenges", routes.homeSection("stack")),
      section("how", "How it works", routes.guide("how")),
      section("participate", "Participate", routes.guide("participate")),
      section("faq", "FAQ", routes.guide("faq")),
    ],
    cta: { label: "Enter mission", href: routes.challenge(featuredSlug) },
  }
}

export function challengeNav(slug: string): NavConfig {
  return {
    back: { label: "All missions", href: routes.home },
    items: [
      section("leaderboard", "Leaderboard", routes.challengeSection(slug, "leaderboard")),
      section("proofs", "Proofs", routes.challengeSection(slug, "proofs")),
      section("discussion", "Discussion", routes.challengeSection(slug, "discussion")),
      section("details", "Details", routes.challengeSection(slug, "details")),
    ],
    cta: { label: "Start solving", href: routes.challengeSection(slug, "details") },
  }
}

/** A circuit mission: its leaderboard (ranked by architecture), then what it is about. */
export function circuitNav(slug: string): NavConfig {
  return {
    back: { label: "All missions", href: routes.home },
    items: [
      section("leaderboard", "Leaderboard", routes.challengeSection(slug, "leaderboard")),
      section("about", "About", routes.challengeSection(slug, "about")),
      section("discussion", "Discussion", routes.challengeSection(slug, "discussion")),
      section("details", "Details", routes.challengeSection(slug, "details")),
    ],
    cta: { label: "Start solving", href: routes.challengeSection(slug, "details") },
  }
}

/** A turbine mission: the leaderboard first, then its designs, what it is and how to take part. */
export function turbineNav(slug: string): NavConfig {
  return {
    back: { label: "All missions", href: routes.home },
    items: [
      section("leaderboard", "Leaderboard", routes.challengeSection(slug, "leaderboard")),
      section("designs", "Designs", routes.challengeSection(slug, "designs")),
      section("about", "About", routes.challengeSection(slug, "about")),
      section("details", "Details", routes.challengeSection(slug, "details")),
    ],
    cta: { label: "Start solving", href: routes.challengeSection(slug, "details") },
  }
}

/** The QSB mission: the leaderboard (a frontier of designs), then the brief and how to enter. */
export function qsbNav(slug: string): NavConfig {
  return {
    back: { label: "All missions", href: routes.home },
    items: [
      section("leaderboard", "Leaderboard", routes.challengeSection(slug, "leaderboard")),
      section("about", "About", routes.challengeSection(slug, "about")),
      section("details", "Details", routes.challengeSection(slug, "details")),
    ],
    cta: { label: "Start solving", href: routes.challengeSection(slug, "details") },
  }
}

/** Ibex: the leaderboard (a Pareto front of designs), every run through its gates, the brief. */
export function ibexNav(slug: string): NavConfig {
  return {
    back: { label: "All missions", href: routes.home },
    items: [
      section("leaderboard", "Leaderboard", routes.challengeSection(slug, "leaderboard")),
      section("inside", "Inside", routes.challengeSection(slug, "inside")),
      section("runs", "Runs", routes.challengeSection(slug, "runs")),
      section("about", "About", routes.challengeSection(slug, "about")),
      section("details", "Details", routes.challengeSection(slug, "details")),
    ],
    cta: { label: "Start solving", href: routes.challengeSection(slug, "details") },
  }
}

/** Stwo on Ethereum: the scored mean and its stages, every round, then the brief. */
export function stwoEthereumNav(slug: string): NavConfig {
  return {
    back: { label: "All missions", href: routes.home },
    items: [
      section("leaderboard", "Leaderboard", routes.challengeSection(slug, "leaderboard")),
      section("rounds", "Rounds", routes.challengeSection(slug, "rounds")),
      section("about", "About", routes.challengeSection(slug, "about")),
      section("details", "Details", routes.challengeSection(slug, "details")),
    ],
    cta: { label: "Start solving", href: routes.challengeSection(slug, "details") },
  }
}

/** Pick the nav for the current URL. */
export function navFor(
  pathname: string,
  featuredSlug: string,
  circuitSlugs: readonly string[] = [],
): NavConfig {
  const slug = /^\/missions\/([a-z0-9-]+)/.exec(pathname)?.[1]
  if (slug === undefined) return landingNav(featuredSlug)
  if ((TURBINE_SLUGS as readonly string[]).includes(slug)) return turbineNav(slug)
  if ((QSB_SLUGS as readonly string[]).includes(slug)) return qsbNav(slug)
  if ((IBEX_SLUGS as readonly string[]).includes(slug)) return ibexNav(slug)
  if ((STWO_ETHEREUM_SLUGS as readonly string[]).includes(slug)) return stwoEthereumNav(slug)
  return circuitSlugs.includes(slug) ? circuitNav(slug) : challengeNav(slug)
}
