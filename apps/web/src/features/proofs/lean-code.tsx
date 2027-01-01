"use client"

import { Fragment, useEffect, useId, useRef, type ReactNode } from "react"

import { fragmentOf } from "./claim"
import { meaningOf, type Token } from "./lean"

/** Shows what a word does while the pointer or the focus is on it, anywhere within one element. */
export function useTip() {
  const rootRef = useRef<HTMLElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    const root = rootRef.current
    const tip = tipRef.current
    if (root === null || tip === null) return
    const hide = () => {
      if (tip.matches(":popover-open")) tip.hidePopover()
    }
    const focused = () => {
      const { activeElement } = document
      return root.contains(activeElement) &&
        activeElement?.matches("[data-word]:focus-visible") === true
        ? activeElement
        : null
    }
    const show = (target: EventTarget | null) => {
      const word = target instanceof Element ? target.closest<HTMLElement>("[data-word]") : null
      const text = meaningOf(word?.dataset["word"] ?? "")
      if (word === null || text === undefined) {
        hide()
        return
      }
      tip.textContent = text
      tip.showPopover()
      const at = word.getBoundingClientRect()
      const { width, height } = tip.getBoundingClientRect()
      const room = document.documentElement.clientWidth - width - 8
      const below = at.bottom + 6
      tip.style.left = `${String(Math.max(8, Math.min(at.left - 8, room)))}px`
      tip.style.top = `${String(below + height > window.innerHeight ? at.top - height - 6 : below)}px`
    }
    const onOver = ({ target, pointerType }: PointerEvent) => {
      if (pointerType !== "touch") show(target)
    }
    // A finger cannot point, so a tap shows it.
    const onClick = ({ target }: Event) => {
      show(target)
    }
    const onFocus = ({ target }: Event) => {
      if (target instanceof Element && target.matches(":focus-visible")) show(target)
    }
    root.addEventListener("pointerover", onOver)
    root.addEventListener("click", onClick)
    root.addEventListener("focusin", onFocus)
    root.addEventListener("focusout", hide)
    root.addEventListener("pointerleave", hide)
    // Tab scrolls to a word that is out of view, and its tip goes along with it.
    const onScroll = () => {
      show(focused())
    }
    root.addEventListener("scroll", onScroll, true)
    return () => {
      root.removeEventListener("pointerover", onOver)
      root.removeEventListener("click", onClick)
      root.removeEventListener("focusin", onFocus)
      root.removeEventListener("focusout", hide)
      root.removeEventListener("pointerleave", hide)
      root.removeEventListener("scroll", onScroll, true)
    }
  }, [])
  return {
    rootRef,
    id,
    tip: <div ref={tipRef} id={id} className="lean-tip" popover="manual" role="tooltip" />,
  }
}

/** Lines of Lean with their numbers. A name opens what it stands for, and a word explains itself. */
export function LeanLines({
  lines,
  from,
  start,
  tip,
  first,
  open,
  onName,
}: {
  lines: readonly (readonly Token[])[]
  /** The first of these lines within the whole, counted from 0. */
  from: number
  /** The number that the whole starts at, or null where the lines are not those of a file. */
  start: number | null
  /** The id of the tip, for a screen reader. */
  tip?: string | undefined
  /** The first place of each explained word, which is the one that takes the focus. */
  first?: ReadonlyMap<string, string>
  /** The name whose meaning is shown. */
  open?: string | null | undefined
  onName?: ((id: string, row: number) => void) | undefined
}) {
  const piece = ({ kind, text, word, id, at }: Token, row: number): ReactNode => {
    if (kind === "link" && id !== undefined && onName !== undefined)
      return (
        <a
          href={fragmentOf(id)}
          aria-expanded={open === `${String(row)}:${id}`}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return
            event.preventDefault()
            event.stopPropagation()
            onName(id, row)
          }}
        >
          {text}
        </a>
      )
    if (kind === undefined || kind === "link") return text
    if (kind === "comment") return <i>{text}</i>
    if (word === undefined) return <b>{text}</b>
    // Each word takes the focus once, where it is first used, so Tab does not stop at every sign.
    return first?.get(word) === `${String(row)}:${String(at)}` ? (
      <button type="button" data-kind={kind} data-word={word} aria-describedby={tip}>
        {text}
      </button>
    ) : (
      <span data-kind={kind} data-word={word}>
        {text}
      </span>
    )
  }
  return (
    <pre className="lean" data-numbered={start === null ? undefined : ""}>
      <code>
        {lines.map((line, index) => {
          const row = from + index
          return (
            <span key={row} className="lean-line" data-line={start === null ? "" : start + row}>
              {line.map((token) => (
                <Fragment key={token.at}>{piece(token, row)}</Fragment>
              ))}
              {"\n"}
            </span>
          )
        })}
      </code>
    </pre>
  )
}

/** Where each explained word is first used. */
export function firstPlaces(lines: readonly (readonly Token[])[]) {
  const first = new Map<string, string>()
  for (const [row, line] of lines.entries())
    for (const { word, at } of line)
      if (word !== undefined && !first.has(word)) first.set(word, `${String(row)}:${String(at)}`)
  return first
}

/** A note, in which the names of Lean stand between backticks. */
export const Words = ({ children }: { children: string }) =>
  children.split("`").map((part, index) =>
    // The parts of a fixed text never change places.
    // eslint-disable-next-line @eslint-react/no-array-index-key
    index % 2 === 1 ? <code key={index}>{part}</code> : <Fragment key={index}>{part}</Fragment>,
  )
