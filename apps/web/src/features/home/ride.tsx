"use client"

import { useEffect, useState, type ComponentType } from "react"

type Arrival = ComponentType<{ from: Element | null; onLanded: () => void }>

/** Asks the browser to have the page ready, where it can. Others load it after the movement. */
function prepare(url: string, eagerness: "moderate" | "immediate") {
  const script = document.createElement("script")
  script.type = "speculationrules"
  script.textContent = JSON.stringify({ prerender: [{ urls: [url], eagerness }] })
  document.head.append(script)
}

/**
 * Takes a visitor from any link to the open station on this page to the station itself, in one
 * movement. Until it is ready, or with reduced motion, those links work as plain links.
 */
export function Ride({ to }: { to: string }) {
  const [arrival, setArrival] = useState<{ View: Arrival } | null>(null)
  const [ride, setRide] = useState<{ from: Element | null } | null>(null)

  useEffect(() => {
    prepare(new URL(to, window.location.href).href, "moderate")
    void import("./arrival").then(
      ({ Arrival }) => {
        setArrival({ View: Arrival })
      },
      () => {
        // The links still work.
      },
    )
    // The browser can bring this page back just as it was left.
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) setRide(null)
    }
    window.addEventListener("pageshow", back)
    return () => {
      window.removeEventListener("pageshow", back)
    }
  }, [to])

  useEffect(() => {
    if (arrival === null) return
    const url = new URL(to, window.location.href).href
    const leave = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null
      if (link?.href !== url || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
      event.preventDefault()
      prepare(url, "immediate")
      setRide({ from: link.closest("[data-ride=from]") })
    }
    document.addEventListener("click", leave, true)
    return () => {
      document.removeEventListener("click", leave, true)
    }
  }, [arrival, to])

  if (arrival === null || ride === null) return null
  return (
    <arrival.View
      from={ride.from}
      onLanded={() => {
        window.location.assign(to)
      }}
    />
  )
}
