"use client"

import { loadOptics, type Optics } from "@/lib/optics"
import { Search, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { StackManifest } from "@/lib/stack-manifest"

const PLACES = [
  ["Research races", "https://autoresearch.fun/", "Home"],
  ...["stwo-cuda", "stwo-metal", "stwo-cpu", "riscv-csp-metal", "riscv-csp-cpu", "femoco"].map(
    (slug) => [
      slug.replaceAll("-", " ").toUpperCase(),
      "https://autoresearch.fun/missions/" + slug,
      "Challenge",
    ],
  ),
]

export function Jump({ manifest }: { manifest: StackManifest }) {
  const destinations = [
    ...Object.entries(manifest.nodes).map(([key, entry]) => [
      entry[0] ?? key,
      "#" + key,
      "Station",
    ]),
    ...PLACES,
  ].map(([name = "", url = "", group = ""]) => ({ name, url, group }))
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fieldRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [index, setIndex] = useState(0)
  const [engine, setEngine] = useState<Optics | null>(null)
  const [opened, setOpened] = useState(false)
  const needle = query.toLowerCase().trim()
  const matches = !opened
    ? []
    : needle === ""
      ? destinations
      : destinations
          .map((item) => {
            const label = (item.name + " " + item.group + " " + item.url).toLowerCase()
            return { ...item, cost: engine?.rank(needle, label) ?? label.indexOf(needle) }
          })
          .filter((item) => item.cost >= 0)
          .sort((a, b) => a.cost - b.cost)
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
            placeholder="Find a race or station…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setIndex(0)
              dialogRef.current?.querySelector("ol")?.scrollTo(0, 0)
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                dialogRef.current?.querySelector<HTMLAnchorElement>("a[data-active=true]")?.click()
              }
              if (matches.length > 0 && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
                event.preventDefault()
                const next =
                  (index + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length
                setIndex(next)
                dialogRef.current
                  ?.querySelectorAll("li")
                  [next]?.scrollIntoView({ block: "nearest" })
              }
            }}
          />
          <button
            type="button"
            aria-label="Close search"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <ol>
          {matches.map(({ name, url, group }, i) => (
            <li key={url}>
              <a data-active={index === i} href={url} onClick={() => dialogRef.current?.close()}>
                {name}
                <small>{group}</small>
              </a>
            </li>
          ))}
        </ol>
        <div className="jump-foot" aria-live="polite">
          {matches.length === 0 ? "No matches. Try another word." : matches[index]?.name}{" "}
          <span>↑ ↓ Enter Esc</span>
        </div>
      </dialog>
    </>
  )
}
