"use client"

import "@/features/console/console.css"
import "@/features/live/live.css"
import "@/features/live/runs.css"
import "@/features/atlas/starknet.css"

import { useLayoutEffect, useRef, type CSSProperties } from "react"

import { OPEN_STATION } from "@/data/listed"
import { StarknetStation } from "@/features/atlas/starknet-station"
import { StarknetTop } from "@/features/atlas/starknet-top"
import { arrive, CUES } from "@/features/console/flight"
import type { StackManifest } from "@/lib/stack-manifest"

import starknet from "../../../public/starknet.json"

const progress: NonNullable<StackManifest["progress"]> = starknet.progress
const nothing = () => {
  // It is a picture of the page that is about to load.
}

/**
 * The open station's page as it will look, uncovered over the home page. It is on another
 * subdomain, so the browser cannot move between the two by itself.
 */
export function Arrival({ from, onLanded }: { from: Element | null; onLanded: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const landedRef = useRef(onLanded)
  useLayoutEffect(() => {
    const root = rootRef.current
    const page = pageRef.current
    if (root === null || page === null) return
    page.querySelector(".console")?.scrollIntoView({ behavior: "instant" })
    return arrive(root, page, from, landedRef.current)
  }, [from])
  return (
    <div ref={rootRef} inert aria-hidden className="fixed inset-0 z-45">
      <div ref={pageRef} className="h-full overflow-hidden bg-bg">
        <div className="stack min-h-[calc(100dvh+20rem)]">
          <StarknetTop />
          <div className="console" data-open="" style={CUES as CSSProperties}>
            <StarknetStation
              id={OPEN_STATION}
              stop={OPEN_STATION}
              here
              landed
              back={nothing}
              open={nothing}
              pathOf={(id) => `/${id}`}
              progress={progress[OPEN_STATION]}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
