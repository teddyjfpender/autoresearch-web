"use client"

import { ArrowLeft, Check, Copy } from "lucide-react"
import { Fragment, useState, type ReactNode, type Ref } from "react"

import type { CrewMember } from "@/lib/crew"
import { lineStyle } from "./line"

interface Way {
  id: string
  label: string
  href: string
}

const NONE: readonly Way[] = []

/** One station, opened in the place of the map: its bar, its subject and a column beside it. */
export function StationFrame({
  id,
  name,
  role,
  color,
  interchange,
  next,
  here,
  onBack,
  onOpen,
  main,
  aside,
  ref,
}: {
  id: string
  name: string
  role: ReactNode
  /** Its own line's colour. Another station can be on the page with it. */
  color: string | undefined
  interchange: boolean
  next: { id: string; label: string; name: string; href: string } | null
  /** False while the station gives way to the map or to another station. */
  here: boolean
  onBack: () => void
  onOpen: (id: string) => void
  main: ReactNode
  aside: ReactNode
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div className="station" ref={ref} inert={!here} style={lineStyle(color)}>
      <div className="station-bar">
        <button
          type="button"
          aria-label="Back to the map"
          aria-describedby={`${id}-name`}
          onClick={onBack}
        >
          <ArrowLeft size={20} />
        </button>
        <i data-interchange={interchange ? "" : undefined} />
        <h2 id={`${id}-name`}>
          <b>
            {name.split(" ").map((word, index) => (
              // A name can stand on two lines on the map, and its words then travel one by one.
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <Fragment key={index}>
                {index === 0 ? null : " "}
                <span>{word}</span>
              </Fragment>
            ))}
          </b>
        </h2>
        <p>{role}</p>
        {next === null ? null : (
          <a
            href={next.href}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return
              event.preventDefault()
              onOpen(next.id)
            }}
          >
            <small>{next.label}</small>
            {next.name} →
          </a>
        )}
      </div>
      <div className="station-body">
        <div className="station-main">{main}</div>
        <aside>{aside}</aside>
      </div>
    </div>
  )
}

/** Everything an agent needs to start, in one message to copy. */
export function AgentPanel({ summary, prompt }: { summary: string; prompt: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    void navigator.clipboard.writeText(prompt).then(() => {
      setCopied(true)
      window.setTimeout(() => {
        setCopied(false)
      }, 2200)
    })
  }
  return (
    <div className="agent">
      <h3>Give this to your agent</h3>
      <p>{summary}</p>
      <pre>{prompt}</pre>
      <button type="button" onClick={copy}>
        {copied ? <Check size={17} /> : <Copy size={17} />}
        {copied ? "Copied" : "Copy the prompt"}
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? "Prompt copied" : ""}
      </span>
    </div>
  )
}

/** What has been tried, oldest first. Choosing one shows it. */
export function Rounds({
  rounds,
  chosen,
  onChoose,
}: {
  rounds: readonly { name: string; change: string }[]
  chosen: number
  onChoose: (index: number) => void
}) {
  return (
    <div className="rounds">
      <ol>
        {rounds.map(({ name }, index) => (
          <li key={name}>
            <button
              type="button"
              aria-pressed={chosen === index}
              onClick={() => {
                onChoose(index)
              }}
            >
              {name}
            </button>
          </li>
        ))}
      </ol>
      {/* They share one place, so the longest sets its height and nothing moves. */}
      <div aria-live="polite">
        {rounds.map(({ name, change }, index) => (
          <p key={name} data-shown={chosen === index || undefined}>
            {change}
          </p>
        ))}
      </div>
    </div>
  )
}

/** Ways to join in. The first is the one filled button, and the rest are plain links. */
export function WaysIn({ ways }: { ways: readonly Way[] }) {
  return (
    <div className="ways">
      {ways.map(({ id, label, href }) => (
        <a key={id} href={href}>
          {label}
        </a>
      ))}
    </div>
  )
}

/** What can wait until after the station itself. */
export function StationFoot({
  note,
  ways = NONE,
  crew,
}: {
  note?: string | undefined
  ways?: readonly Way[]
  crew: readonly CrewMember[]
}) {
  if (note === undefined && ways.length + crew.length === 0) return null
  return (
    <div className="station-foot">
      {note === undefined ? null : <p>{note}</p>}
      <div>
        {ways.map((way) => (
          <a key={way.id} href={way.href}>
            {way.label} ↗
          </a>
        ))}
        {crew.map((person) => (
          <a key={person.login} href={person.url}>
            @{person.login}
          </a>
        ))}
      </div>
    </div>
  )
}
