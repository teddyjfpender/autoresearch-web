"use client"

import type { CSSProperties } from "react"

import type { Line, Part, Sign } from "./formulas"
import type { Room } from "./maths"

/** Lets the keyboard reach a formula that is too wide for its place, and no other. */
function reach(element: HTMLElement) {
  if (element.scrollWidth > element.clientWidth + 1) element.tabIndex = 0
  else element.removeAttribute("tabindex")
}
let sizes: ResizeObserver | null = null
function watch(element: HTMLElement | null) {
  if (element === null) return
  sizes ??= new ResizeObserver((entries) => {
    for (const { target } of entries) if (target instanceof HTMLElement) reach(target)
  })
  const { fonts } = document
  const again = () => {
    reach(element)
  }
  sizes.observe(element)
  fonts.addEventListener("loadingdone", again)
  return () => {
    sizes?.unobserve(element)
    fonts.removeEventListener("loadingdone", again)
  }
}

/** One formula, which goes on to a new line where it can and scrolls where it cannot. */
export const Formula = ({ html, say }: Line) => (
  <div ref={watch} className="formula">
    <span className="sr-only">{say}</span>
    {/* Our own text, drawn by KaTeX when the site was built, with nothing in it from a reader. */}
    {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
    <span dangerouslySetInnerHTML={{ __html: html }} />
  </div>
)

/** Keeps the room of this many formulas until they come. */
export const roomOf = (count = 0) => ({ "--lines": count }) as CSSProperties

const LABELS: Readonly<Record<Part, string>> = { let: "Let", given: "Given", then: "Then" }

/** A statement in maths. Where its note comes in two pieces, each has its own part of it. */
export function Statement({
  room,
  lines,
  isFirst,
  isLast,
}: {
  room: Room
  /** Undefined until they come, and null if they do not. */
  lines: readonly (Line & { part: Part })[] | null | undefined
  isFirst: boolean
  isLast: boolean
}) {
  if (lines === null)
    return isFirst ? <p role="alert">The formula is not available right now.</p> : null
  const parts = (Object.keys(LABELS) as Part[]).filter(
    (part) => room.parts.includes(part) && (part === "then" ? isLast : isFirst),
  )
  return (
    <dl className="maths">
      {parts.map((part) => (
        <div key={part}>
          <dt>{LABELS[part]}</dt>
          <dd style={roomOf(room.parts.filter((other) => other === part).length)}>
            {lines
              ?.filter((line) => line.part === part)
              .map((line) => (
                <Formula key={line.say} {...line} />
              ))}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** What the signs in a claim's formulas mean, most needed first. */
export function Signs({
  count,
  signs,
  isOpen,
  onToggle,
}: {
  count: number
  signs: readonly Sign[] | undefined
  isOpen: boolean
  onToggle: (isOpen: boolean) => void
}) {
  return (
    <details
      className="signs"
      open={isOpen}
      onToggle={({ currentTarget }) => {
        if (currentTarget.open !== isOpen) onToggle(currentTarget.open)
      }}
    >
      <summary>What the signs mean ({String(count)})</summary>
      <dl style={roomOf(count)}>
        {signs?.map(({ html, say, text }) => (
          <div key={say + text}>
            <dt>
              <Formula html={html} say={say} />
            </dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
