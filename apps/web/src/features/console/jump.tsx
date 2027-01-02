"use client"

import "./jump.css"

import { loadOptics, type Optics } from "@/lib/optics"
import { Search, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useBase, type Site } from "./use-base"

/** One of this page's own places. Its url is relative to the site it belongs to. */
export interface Destination {
  name: string
  url: string
  group: string
}

const NONE: readonly Destination[] = []
const PLACES = [
  ["Research races", "https://autoresearch.fun/", "Home"],
  ["Starknet stack", "https://starknet.autoresearch.fun/", "Map"],
  ["Proof atlas", "https://starknet.autoresearch.fun/proofs", "Lean"],
  ["Gaming", "https://gaming.autoresearch.fun/", "Map"],
  ...["stwo-cuda", "stwo-metal", "stwo-cpu", "riscv-csp-metal", "riscv-csp-cpu", "femoco"].map(
    (slug) => [
      slug.replaceAll("-", " ").toUpperCase(),
      "https://autoresearch.fun/missions/" + slug,
      "Challenge",
    ],
  ),
]

export function Jump({
  site,
  destinations: own = NONE,
  inPlace = false,
  placeholder = "Find a race or station…",
  action,
}: {
  site?: Site
  /** Listed before the rest of the site. */
  destinations?: readonly Destination[]
  /** They belong to the map on this page, which opens them without loading the page again. */
  inPlace?: boolean
  placeholder?: string
  /** Something this page can do, offered as the last row. */
  action?: { label: string; run: () => void }
}) {
  const base = useBase(site)
  const destinations = [
    ...own.map((item) => ({ ...item, url: base + item.url, inPlace })),
    ...PLACES.map(([name = "", url = "", group = ""]) => ({ name, url, group, inPlace: false })),
  ]
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fieldRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [index, setIndex] = useState(0)
  const [engine, setEngine] = useState<Optics | null>(null)
  const [opened, setOpened] = useState(false)
  const close = () => dialogRef.current?.close()
  const needle = query.toLowerCase().trim()
  const matches = !opened
    ? []
    : needle === ""
      ? destinations
      : destinations
          .map((item) => {
            // A fragment holds settings, which nobody looks for.
            const [address = ""] = item.url.split("#")
            const label = (item.name + " " + item.group + " " + address).toLowerCase()
            return { ...item, cost: engine?.rank(needle, label) ?? label.indexOf(needle) }
          })
          .filter((item) => item.cost >= 0)
          .sort((a, b) => a.cost - b.cost + (a.name.length - b.name.length) / 1e4)
  const rows = matches.length + (action === undefined ? 0 : 1)
  function show() {
    setOpened(true)
    void loadOptics().then(setEngine)
    setQuery("")
    setIndex(0)
    dialogRef.current?.showModal()
    fieldRef.current?.focus()
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        if (dialogRef.current?.open === true) dialogRef.current.close()
        else show()
      }
    }
    window.addEventListener("keydown", shortcut)
    return () => {
      window.removeEventListener("keydown", shortcut)
    }
  }, [])
  return (
    <>
      <button
        type="button"
        aria-label="Find a challenge or station"
        aria-haspopup="dialog"
        className="jump-key"
        onClick={show}
      >
        <Search size={16} />
        <kbd>⌘ K</kbd>
      </button>
      <dialog
        onClose={() => {
          setOpened(false)
        }}
        className="jump"
        ref={dialogRef}
        aria-label="Navigate research"
      >
        <div className="jump-search">
          <Search size={18} />
          <input
            ref={fieldRef}
            aria-label="Filter destinations"
            maxLength={80}
            placeholder={placeholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setIndex(0)
              dialogRef.current?.querySelector("ol")?.scrollTo(0, 0)
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                // Opening a station moves the focus, and this key must not press what it lands on.
                event.preventDefault()
                dialogRef.current?.querySelector<HTMLElement>("[data-active=true]")?.click()
              }
              if (rows > 0 && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
                event.preventDefault()
                const next = (index + (event.key === "ArrowDown" ? 1 : -1) + rows) % rows
                setIndex(next)
                dialogRef.current
                  ?.querySelectorAll("li")
                  [next]?.scrollIntoView({ block: "nearest" })
              }
            }}
          />
          <button type="button" aria-label="Close search" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <ol>
          {matches.map(({ name, url, group, inPlace }, i) => (
            <li key={url}>
              <a
                data-active={index === i}
                href={url}
                onClick={(event) => {
                  close()
                  if (!inPlace || event.metaKey || event.ctrlKey || event.shiftKey) return
                  event.preventDefault()
                  window.history.pushState(null, "", url)
                  // The map follows the address, as it does for the browser's own back button.
                  window.dispatchEvent(new PopStateEvent("popstate"))
                }}
              >
                {name}
                <small>{group}</small>
              </a>
            </li>
          ))}
          {opened && action !== undefined ? (
            <li>
              <button
                type="button"
                data-active={index === matches.length}
                onClick={() => {
                  close()
                  action.run()
                }}
              >
                {action.label}
              </button>
            </li>
          ) : null}
        </ol>
        <div className="jump-foot" aria-live="polite">
          {rows === 0 ? "No matches. Try another word." : (matches[index]?.name ?? action?.label)}{" "}
          <span>↑ ↓ Enter Esc</span>
        </div>
      </dialog>
    </>
  )
}
