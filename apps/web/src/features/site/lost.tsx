"use client"

import { Button } from "@autoresearch/ui/components/button"
import { Container } from "@autoresearch/ui/components/layout"
import { ThemeToggle } from "@autoresearch/ui/components/theme-toggle"
import { ArrowLeft } from "lucide-react"
import { useSyncExternalStore } from "react"

import { Jump } from "../console/jump"
import { pathIn, useBase, type Site } from "../console/use-base"
import { useApex } from "./use-apex"

const NAMES = { starknet: "Starknet", gaming: "Gaming" }

const subscribe = () => () => {
  // The host never changes while a page is open.
}
/** The map whose subdomain this is, which the server cannot tell. */
function hostSite(): Site | "other" {
  const [sub] = window.location.hostname.split(".")
  return sub === "starknet" || sub === "gaming" ? sub : "other"
}

/** An address with nothing behind it. On a map's own site, the way on is that map. */
export function Lost({ site: known, bar = true }: { site?: Site; bar?: boolean }) {
  const host = useSyncExternalStore(subscribe, hostSite, () => "unknown" as const)
  const site = known ?? (host === "starknet" || host === "gaming" ? host : undefined)
  const map = pathIn(useBase(site), null)
  const apex = useApex()
  // Until the page knows its host, only the whole address is sure to be right.
  const home = host === "unknown" ? "https://autoresearch.fun/" : `${apex}/`
  return (
    <>
      {bar ? (
        <Container>
          <nav className="flex h-13 items-center justify-between border-b border-line-strong font-mono text-xs min-[741px]:text-sm">
            <a
              href={home}
              className="flex items-center gap-1.5 hover:underline hover:underline-offset-4 min-[741px]:gap-2"
            >
              <ArrowLeft className="size-4 shrink-0" />
              autoresearch.fun
            </a>
            <div className="flex items-center gap-1">
              <Jump />
              <ThemeToggle />
            </div>
          </nav>
        </Container>
      ) : null}
      <Container className="flex min-h-[80svh] flex-col items-start justify-center gap-8 pt-24">
        <p className="text-label">404 · proof rejected</p>
        <h1 className="text-6xl font-normal tracking-[-0.05em] sm:text-8xl">
          Nothing <em className="font-display font-normal">verifies</em> here.
        </h1>
        <Button asChild>
          {site === undefined ? (
            <a href={home}>Back to autoresearch.fun</a>
          ) : (
            <a href={map}>Open the {NAMES[site]} map</a>
          )}
        </Button>
      </Container>
    </>
  )
}
