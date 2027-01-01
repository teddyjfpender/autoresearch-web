import { useSyncExternalStore } from "react"

/** Each has a subdomain of its own, where its addresses lose their first part. */
export type Site = "starknet" | "gaming"

const subscribe = () => () => {
  // The host never changes while a page is open.
}

/** What comes before a station's address: "" on the site's own subdomain, else "/<site>". */
export const useBase = (site: Site | undefined) =>
  useSyncExternalStore(
    subscribe,
    () =>
      site === undefined || window.location.hostname === `${site}.autoresearch.fun`
        ? ""
        : `/${site}`,
    () => (site === undefined ? "" : `/${site}`),
  )

/** The address of a station, or of its map. */
export const pathIn = (base: string, id: string | null) =>
  id === null ? (base === "" ? "/" : base) : `${base}/${id}`

/** The part of an address after the site, in either of its two forms. */
export const withinSite = (site: Site, path: string) =>
  path.replace(new RegExp(`^/${site}(?=/|$)`), "").slice(1)
