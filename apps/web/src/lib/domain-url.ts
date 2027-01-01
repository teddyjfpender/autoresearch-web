import type { Route } from "next"

import type { DomainId } from "@/data/domains"
import { LEAD_MISSION, OPEN_STATION } from "@/data/listed"

import { routes } from "./routes"

/**
 * The apex host the area subdomains hang off, e.g. "autoresearch.fun" or "localhost:3000".
 * Without it, areas are linked by path (/domains/quantum), which also works on preview URLs.
 */
const ROOT = process.env["NEXT_PUBLIC_ROOT_DOMAIN"] ?? ""

const origin = (host: string) => `${host.startsWith("localhost") ? "http" : "https"}://${host}`

/** Link to an area's landing page: its subdomain when one is configured. */
export function domainHref(id: DomainId): Route {
  // Typed routes come from `next typegen` / `next build`; without them the cast looks redundant.
  return (ROOT !== "" ? origin(`${id}.${ROOT}`) : `/domains/${id}`) as Route
}

/** Link to a map: its own subdomain when one is configured. */
export const mapHref = (site: "starknet" | "gaming"): Route =>
  (ROOT !== "" ? origin(`${site}.${ROOT}`) : `/${site}`) as Route

/** Link to a mission. The leading one is a station on the Starknet map; the others have a page. */
export const missionHref = (slug: string): Route =>
  slug === LEAD_MISSION
    ? (`${mapHref("starknet")}/${OPEN_STATION}` as Route)
    : routes.challenge(slug)
