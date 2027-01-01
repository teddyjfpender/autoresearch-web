"use client"

import { useTheme } from "@autoresearch/ui/hooks/use-theme"
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"

import { MapConsole, type StationSlot } from "@/features/console/console"
import { Jump } from "@/features/console/jump"
import { stationOf, stopOn, trackOf } from "@/features/console/map-spec"
import { AgentPanel, StationFrame } from "@/features/console/station-frame"
import { useBase } from "@/features/console/use-base"

import { claimPrompt, fragmentOf, plainName, readPlace, tourFragment } from "./claim"
import type { ProofMap } from "./proof-map"
import { closeViewer, proofViewer, travel } from "./viewer"

function subscribeAddress(onChange: () => void) {
  window.addEventListener("popstate", onChange)
  window.addEventListener("hashchange", onChange)
  return () => {
    window.removeEventListener("popstate", onChange)
    window.removeEventListener("hashchange", onChange)
  }
}
const useFragment = () =>
  useSyncExternalStore(
    subscribeAddress,
    () => window.location.hash,
    () => "",
  )
const useViewerState = () =>
  useSyncExternalStore(
    (onChange) => proofViewer().subscribe(onChange),
    () => proofViewer().state(),
    () => "waiting" as const,
  )

const warm = () => {
  proofViewer().load()
}

/** The proof map. Each of its claims opens in the atlas's own viewer, in the frame every map shares. */
export function ProofConsole(proofs: ProofMap) {
  const { map, labels } = proofs
  const base = useBase("starknet")
  const shelfRef = useRef<HTMLDivElement>(null)
  const { theme } = useTheme()
  useLayoutEffect(() => {
    if (shelfRef.current !== null) proofViewer().shelve(shelfRef.current)
    return closeViewer
  }, [])
  useEffect(() => {
    proofViewer().matchTheme()
  }, [theme])
  useEffect(() => {
    // With the viewer ready before a click, its diagram draws while the panels close in. Phones wait for a tap.
    if (!window.matchMedia("(min-width: 741px)").matches) return
    const timer = window.setTimeout(warm, 600)
    return () => {
      window.clearTimeout(timer)
    }
  }, [])
  useEffect(() => {
    if (readPlace(window.location.hash) === null) delete document.documentElement.dataset["opening"]
  }, [])
  return (
    <MapConsole
      map={map}
      initial={null}
      pathOf={(id) => `${base}/proofs${id === null ? "" : fragmentOf(id)}`}
      nameOf={(id) => labels[id] ?? plainName(id)}
      read={({ hash }) => readPlace(hash)?.id ?? null}
      // The viewer's own map, as older addresses have it, is the map on this page.
      moved={({ hash }) => {
        const place = readPlace(hash)
        return place?.overview === true ? place.id : null
      }}
      warm={warm}
      tools={
        <>
          <button
            type="button"
            onPointerEnter={warm}
            onFocus={warm}
            onClick={() => {
              proofViewer().press("tours")
            }}
          >
            Guided tours
          </button>
          <button
            type="button"
            onPointerEnter={warm}
            onFocus={warm}
            onClick={() => {
              proofViewer().press("search")
            }}
          >
            Find a declaration
          </button>
          <button
            type="button"
            onPointerEnter={warm}
            onFocus={warm}
            onClick={() => {
              proofViewer().press("help")
            }}
          >
            Help
          </button>
        </>
      }
      station={(slot) => <ClaimStation {...slot} proofs={proofs} />}
      layer={<div ref={shelfRef} className="claim-shelf" />}
    />
  )
}

/** One claim: the viewer's reading of it and what it rests on, and the way to hand it to an agent. */
function ClaimStation({
  id,
  stop,
  here,
  landed,
  back,
  open,
  proofs: { map, claims, labels, tours },
}: StationSlot & { proofs: ProofMap }) {
  const slotRef = useRef<HTMLDivElement>(null)
  const state = useViewerState()
  const fragment = useFragment()
  /** What the address said while it named this claim. A claim being covered keeps its own. */
  const [at, setAt] = useState(fragment)
  if (here && at !== fragment && readPlace(fragment)?.id === id) setAt(fragment)
  /** Where a claim that is not on the map was reached from. */
  const [from] = useState(stop)

  useLayoutEffect(() => {
    delete document.documentElement.dataset["opening"]
    const slot = slotRef.current
    if (here && slot !== null) proofViewer().enter(slot)
  }, [here])
  useEffect(() => {
    if (here) proofViewer().follow()
    else proofViewer().pause()
  }, [here])
  useEffect(() => {
    if (here && landed) proofViewer().landed()
  }, [here, landed])
  useLayoutEffect(() => {
    const slot = slotRef.current
    return () => {
      if (slot !== null) proofViewer().leave(slot)
    }
  }, [])
  // An address can name a declaration that has since gone.
  const claim = claims[id] ?? (state === "loaded" ? proofViewer().claim(id) : undefined)
  const isMissing = here && landed && state === "loaded" && claim === undefined
  useEffect(() => {
    if (isMissing) back()
  }, [isMissing, back])

  const isOnMap = stationOf(map, id) !== null
  const { name, color, next } = stopOn(map, id)
  const nameOf = (other: string) => claims[other]?.label ?? labels[other] ?? plainName(other)
  const place = readPlace(at)
  const tour = place?.tour == null ? undefined : tours[place.tour]
  const step = place?.step ?? 0
  const ahead = tour?.steps[step + 1]
  const through = tours.flatMap((item, index) => (item.steps.includes(id) ? [{ item, index }] : []))
  const line = isOnMap ? (trackOf(map, id)?.name ?? "") : ""
  return (
    <StationFrame
      id={id}
      name={isOnMap ? name : nameOf(id)}
      role={
        tour !== undefined
          ? `${tour.title} · ${String(step + 1)} of ${String(tour.steps.length)}`
          : place?.to != null
            ? `Planned route to ${nameOf(place.to)}`
            : [line, claim?.project, claim?.kind]
                .filter((part) => part != null && part !== "")
                .join(" · ")
      }
      color={isOnMap ? color : trackOf(map, from)?.color}
      interchange={false}
      next={
        place?.tour != null
          ? ahead === undefined
            ? null
            : {
                id: ahead,
                label: "Next on the tour",
                name: nameOf(ahead),
                href: tourFragment(place.tour, step + 1, ahead),
              }
          : isOnMap && place?.to == null
            ? { ...next, href: fragmentOf(next.id) }
            : null
      }
      here={here}
      onBack={back}
      onOpen={(to) => {
        if (place?.tour != null) travel(tourFragment(place.tour, step + 1, to))
        else open(to)
      }}
      main={
        <>
          <div ref={slotRef} className="claim-slot" data-claim={id} />
          <div className="claim-first">
            <div>
              <p>{claim?.text}</p>
              {claim?.note === undefined ? null : <p>{claim.note}</p>}
            </div>
            {state === "failed" ? (
              <p role="alert">The proof data is not available right now. Try again later.</p>
            ) : (
              <p role="status">Loading the proof…</p>
            )}
          </div>
        </>
      }
      aside={
        <>
          <AgentPanel
            summary="The claim, its conditions, what its proof rests on and how to check it, in one message."
            prompt={claim === undefined ? "" : claimPrompt(id, claim)}
          />
          <div className="claim-tours">
            <h3>{through.length === 0 ? "Guided tours" : "On these tours"}</h3>
            {through.map(({ item, index }) => (
              <a
                key={item.title}
                href={tourFragment(index, 0, item.steps[0] ?? id)}
                aria-current={item === tour ? "true" : undefined}
              >
                {item.title}
                <small>{String(item.steps.length)} stops</small>
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                proofViewer().press("tours")
              }}
            >
              All tours and comparisons
            </button>
            <button
              type="button"
              onClick={() => {
                proofViewer().press("help")
              }}
            >
              How to read the proofs
            </button>
          </div>
        </>
      }
    />
  )
}

/** The site's search, with every claim on the map and a way on to the rest of the atlas. */
export function ProofJump({ map }: { map: ProofMap["map"] }) {
  return (
    <Jump
      site="starknet"
      inPlace
      destinations={map.manifest.tracks.flatMap(({ name: group, steps }) =>
        steps.map((id) => ({
          name: map.manifest.nodes[id]?.[0] ?? id,
          url: `/proofs${fragmentOf(id)}`,
          group,
        })),
      )}
      action={{
        label: "Find any declaration in the atlas",
        run: () => {
          proofViewer().press("search")
        },
      }}
    />
  )
}
