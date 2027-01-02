import { useSyncExternalStore } from "react"

import { isDomainId } from "@/data/domains"

const subscribe = () => () => {
  // The host never changes while a page is open.
}

/**
 * The origin of autoresearch.fun when this page is served on one of its subdomains, where "/" is
 * that subdomain's own page. Empty on autoresearch.fun itself, so a path stays within the site.
 */
export const useApex = () =>
  useSyncExternalStore(
    subscribe,
    () => {
      const { protocol, host } = window.location
      const [sub = "", ...rest] = host.split(".")
      const ours = isDomainId(sub) || sub === "starknet" || sub === "gaming"
      return ours && rest.length > 0 ? `${protocol}//${rest.join(".")}` : ""
    },
    () => "",
  )
