"use client"

import { X } from "lucide-react"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"

import { fragmentOf } from "./claim"
import { Formula, roomOf, Signs, Statement } from "./formula"
import { useFormulas, type Line } from "./formulas"
import { readLean } from "./lean"
import { firstPlaces, LeanLines, useTip, Words } from "./lean-code"
import { useNames, type Meaning } from "./names"
import type { Reading, Step } from "./reading"

/** From this many lines, a proof shows its steps first and the lines of one step at a time. */
const LONG = 30
/** Up to this many signs are explained without being asked. */
const FEW = 3

/** How a claim was left, so that it looks the same when the reader comes back to it. */
interface Left {
  top: number
  isAll: boolean
  chosen: number | null
  open: { id: string; row: number } | null
  /** Whether the signs are explained. Null until the reader has said so. */
  signs: boolean | null
}
const left = new Map<string, Left>()
const UNREAD: Left = { top: 0, isAll: false, chosen: null, open: null, signs: null }

type Part = Pick<Reading, "code" | "isPublic" | "statement" | "start"> &
  Partial<Reading> & { isDefinition?: boolean }

/** A claim to read: an idea it needs, what it states, an example, and its proof in steps. */
export function ClaimReading({
  id,
  reading,
  next,
  labelOf,
  saysOf,
  isOnMap,
  onOpen,
}: {
  id: string
  reading: Part
  /** The claim that comes after it, whose formulas are made ready. */
  next: string | undefined
  labelOf: (id: string) => string
  /** The plain words for a claim on the map. */
  saysOf: (id: string) => string | undefined
  isOnMap: (id: string) => boolean
  onOpen: (id: string) => void
}) {
  const {
    code,
    term,
    note,
    example,
    given,
    then = [],
    isExact = false,
    rests = [],
    within,
    isPublic,
    isDefinition = false,
    maths: room,
  } = reading
  const lines = useMemo(() => readLean(code.text, code.links), [code])
  const first = useMemo(() => firstPlaces(lines), [lines])
  const { rootRef, tip, id: tipId } = useTip()
  const { names, hasFailed } = useNames(true)
  const maths = useFormulas(room === undefined ? undefined : id, next)
  const [was] = useState(() => left.get(id) ?? UNREAD)
  const [chosen, setChosen] = useState(was.chosen)
  const [isAll, setIsAll] = useState(was.isAll)
  const [open, setOpen] = useState(was.open)
  const [signs, setSigns] = useState(was.signs)
  const stepsRef = useRef<HTMLOListElement>(null)

  useLayoutEffect(() => {
    rootRef.current?.scrollTo({ top: was.top, behavior: "instant" })
  }, [rootRef, was])
  useEffect(() => {
    left.set(id, { top: left.get(id)?.top ?? was.top, isAll, chosen, open, signs })
  }, [id, was, isAll, chosen, open, signs])
  useEffect(() => {
    const word = () => rootRef.current?.querySelector<HTMLElement>('a[aria-expanded="true"]')
    if (open === null) return
    if (document.activeElement === document.body) word()?.focus({ preventScroll: true })
    // Escape closes the meaning of a name first, and the claim only after that.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]") !== null) return
      event.preventDefault()
      event.stopPropagation()
      word()?.focus({ preventScroll: true })
      setOpen(null)
    }
    window.addEventListener("keydown", onKey, true)
    return () => {
      window.removeEventListener("keydown", onKey, true)
    }
  }, [open, rootRef])

  const end = isPublic && reading.statement < lines.length ? reading.statement : lines.length
  const steps: readonly Step[] =
    note?.steps ??
    (end < lines.length
      ? [
          { from: 1, to: end, text: "" },
          { from: end + 1, to: lines.length, text: "" },
        ]
      : [{ from: 1, to: lines.length, text: "" }])
  const states = steps.filter(({ from }) => from <= end)
  const proves = steps.filter(({ from }) => from > end)
  const isLong = lines.length > LONG && note !== undefined

  const choose = (index: number) => {
    setChosen(chosen === index ? null : index)
  }
  const name = (other: string, row: number) => {
    setOpen(open?.id === other && open.row === row ? null : { id: other, row })
  }
  /** Notes count lines from the start of the claim, and the page shows the numbers of the file. */
  const numbered = (text: string) =>
    text.replaceAll(/\blines? \d+(?:(?: to | and |, )\d+)*/gi, (found) =>
      found.replaceAll(/\d+/g, (line) => String(Number(line) + reading.start - 1)),
    )
  const linesOf = (from: number, to: number) =>
    from === to ? null : (
      <LeanLines
        lines={lines.slice(from, to)}
        from={from}
        start={isPublic ? reading.start : null}
        tip={tipId}
        first={first}
        open={open === null ? null : `${String(open.row)}:${open.id}`}
        onName={name}
      />
    )
  const codeOf = ({ from, to }: Step) => {
    const isOpen = open !== null && open.row >= from - 1 && open.row < to
    // What a name stands for comes right under its own line.
    const split = isOpen ? open.row + 1 : to
    return (
      <>
        {linesOf(from - 1, split)}
        {isOpen ? (
          <NameCard
            id={open.id}
            meaning={names?.[open.id]}
            state={names !== null ? "ready" : hasFailed ? "failed" : "loading"}
            label={isOnMap(open.id) ? labelOf(open.id) : undefined}
            says={saysOf(open.id)}
            formula={maths?.where.find(({ names: about }) => about.includes(open.id))}
            onClose={() => {
              setOpen(null)
            }}
            onOpen={onOpen}
          />
        ) : null}
        {linesOf(split, to)}
      </>
    )
  }

  return (
    <section
      ref={rootRef}
      className="reading"
      aria-label={`${labelOf(id)}, to read`}
      onScroll={({ target, currentTarget }) => {
        if (target === currentTarget)
          left.set(id, { ...(left.get(id) ?? was), top: currentTarget.scrollTop })
      }}
    >
      {term === undefined ? null : (
        <p className="reading-term">
          <b>{term.term}.</b> {term.text}
        </p>
      )}
      <h3>
        {within !== undefined
          ? "A condition, not a proof"
          : isDefinition
            ? "The definition"
            : "The statement"}
      </h3>
      {states.map((step, index) => (
        <div key={step.from}>
          {step.text === "" ? null : (
            <p>
              <Words>{numbered(step.text.replace(/^The statement[.:] /, ""))}</Words>
            </p>
          )}
          {room === undefined ? null : (
            <>
              <Statement
                room={room}
                lines={maths === null ? null : maths?.statement}
                isFirst={index === 0}
                isLast={index === states.length - 1}
              />
              {index < states.length - 1 || maths === null ? null : (
                <Signs
                  count={room.signs}
                  signs={maths?.where}
                  isOpen={signs ?? room.signs <= FEW}
                  onToggle={setSigns}
                />
              )}
            </>
          )}
          {codeOf(step)}
        </div>
      ))}
      {note !== undefined || then.length === 0 ? null : (
        <dl data-exact={isExact ? "" : undefined}>
          {given === undefined ? null : (
            <div>
              <dt>Given</dt>
              <dd>{given}</dd>
            </div>
          )}
          {isExact ? (
            ["This", "Exactly when"].map((side, index) => (
              <div key={side}>
                <dt>{side}</dt>
                <dd>{then[index]}</dd>
              </div>
            ))
          ) : (
            <div>
              <dt>{given === undefined ? "It says" : "Then"}</dt>
              <dd>{then.join(" ")}</dd>
            </div>
          )}
        </dl>
      )}
      {example === undefined ? null : (
        <Example key={id} example={example} at={reading.guide?.example ?? 0} />
      )}
      {within === undefined ? null : (
        <>
          <h3>The whole list it belongs to</h3>
          {note === undefined ? null : (
            <p>
              <Words>{note.idea}</Words>
            </p>
          )}
          <Source text={names?.[within]?.source} />
        </>
      )}
      {proves.length === 0 ? null : (
        <>
          <h3>
            The proof
            <small>
              Lean checked this code.
              {note === undefined
                ? ""
                : " The notes and formulas are a guide written for this site."}
            </small>
          </h3>
          {note === undefined ? null : (
            <p>
              <Words>{note.idea}</Words>
            </p>
          )}
          {isLong ? (
            <button
              type="button"
              className="reading-all"
              aria-pressed={isAll}
              onClick={() => {
                setIsAll(!isAll)
              }}
            >
              {isAll ? "Show the steps only" : `Show all ${String(lines.length - end)} lines`}
            </button>
          ) : null}
          <ol ref={stepsRef}>
            {proves.map((step, index) => {
              const isShown = !isLong || isAll || chosen === index
              return (
                <li key={step.from} data-chosen={chosen === index ? "" : undefined}>
                  {step.text === "" ? null : (
                    <button
                      type="button"
                      {...(isLong && !isAll
                        ? { "aria-expanded": isShown }
                        : { "aria-pressed": chosen === index })}
                      onClick={() => {
                        choose(index)
                      }}
                      onKeyDown={(event) => {
                        const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
                        const to = by === undefined ? undefined : index + by
                        if (to === undefined || proves[to] === undefined) return
                        event.preventDefault()
                        setChosen(to)
                        const next =
                          stepsRef.current?.children[to]?.querySelector<HTMLElement>("button")
                        next?.focus({ preventScroll: true })
                        next?.parentElement?.scrollIntoView({ block: "nearest" })
                      }}
                    >
                      <span>
                        <Words>{numbered(step.text)}</Words>
                      </span>
                      {isShown ? null : (
                        <small>
                          {step.to === step.from
                            ? "1 line"
                            : `${String(step.to - step.from + 1)} lines`}
                        </small>
                      )}
                    </button>
                  )}
                  {(room?.steps[step.from] ?? 0) === 0 || maths === null ? null : (
                    <div className="step-maths" style={roomOf(room?.steps[step.from])}>
                      {maths?.steps[step.from]?.map((line) => (
                        <Formula key={line.say} {...line} />
                      ))}
                    </div>
                  )}
                  {isShown ? (
                    // The step's own button does the same for the keyboard.
                    <div
                      role="presentation"
                      onClick={() => {
                        if (window.getSelection()?.isCollapsed !== false) setChosen(index)
                      }}
                    >
                      {codeOf(step)}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ol>
        </>
      )}
      {isPublic || rests.length === 0 ? null : (
        <>
          <h3>What its proof rests on</h3>
          <ul>
            {rests.map((other) => (
              <li key={other}>
                <ClaimLink id={other} onOpen={onOpen}>
                  {labelOf(other)}
                </ClaimLink>{" "}
                {saysOf(other)}
              </li>
            ))}
          </ul>
        </>
      )}
      {tip}
    </section>
  )
}

export function ClaimLink({
  id,
  onOpen,
  children,
}: {
  id: string
  onOpen: (id: string) => void
  children: string
}) {
  return (
    <a
      href={fragmentOf(id)}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        onOpen(id)
      }}
    >
      {children}
    </a>
  )
}

/** Lean that is only there to look at. */
function Source({ text }: { text: string | undefined }) {
  const lines = useMemo(() => readLean(text ?? "", []), [text])
  return text === undefined ? null : <LeanLines lines={lines} from={0} start={null} />
}

export const intoView = (element: HTMLElement | null) => {
  element?.scrollIntoView({ block: "nearest", behavior: "instant" })
}

/** The comment above a declaration, which the card shows as words. */
const COMMENT = /^\/--[\s\S]*?-\/\s*/

/** A formula that only repeats the name of the card tells nothing. */
const isName = ({ say }: Line) => /^[\w']+(?:, [\w']+)*$/.test(say)

/** What a name stands for, right under the line that uses it. */
function NameCard({
  id,
  meaning,
  state,
  label,
  says,
  formula,
  onClose,
  onOpen,
}: {
  id: string
  meaning: Meaning | undefined
  state: "loading" | "ready" | "failed"
  /** Its own name on the map, for a claim that is there. */
  label: string | undefined
  says: string | undefined
  /** What it says in signs, where the claim explains it. */
  formula: Line | undefined
  onClose: () => void
  onOpen: (id: string) => void
}) {
  const words = says ?? meaning?.doc.replaceAll("**", "").trim() ?? ""
  return (
    <div ref={intoView} className="name-card">
      <div>
        <b>{label ?? meaning?.name.split(".").slice(-2).join(".") ?? ""}</b>
        {meaning === undefined ? null : <small>{meaning.kind}</small>}
        <ClaimLink id={id} onOpen={onOpen}>
          {label === undefined ? "Open it" : "Open this claim"}
        </ClaimLink>
        <button type="button" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      {words === "" ? null : (
        <p>
          <Words>{words}</Words>
        </p>
      )}
      {formula === undefined || isName(formula) ? null : (
        <Formula html={formula.html} say={formula.say} />
      )}
      {state === "loading" ? <p role="status">Loading…</p> : null}
      {state === "failed" ? <p role="alert">This name is not available right now.</p> : null}
      <Source text={(meaning?.source ?? meaning?.signature)?.replace(COMMENT, "")} />
    </div>
  )
}

const cells = (row: readonly string[]) =>
  row.map((cell) => (cell === "·" ? "empty" : cell)).join(", ")

/** A small recorded case. Each choice shows what comes of it. */
function Example({
  example: { title, rows },
  at,
}: {
  example: NonNullable<Reading["example"]>
  at: number
}) {
  const [chosen, setChosen] = useState(at)
  const row = rows[chosen]
  return (
    <div className="example">
      <div role="group" aria-label={`Try it: ${title}`}>
        <b>Try it</b>
        {rows.map(({ choice }, index) => (
          <button
            key={choice}
            type="button"
            aria-pressed={chosen === index}
            onClick={() => {
              setChosen(index)
            }}
          >
            {choice}
          </button>
        ))}
      </div>
      <p aria-live="polite">
        {row?.before === undefined ? null : (
          <b>
            {cells(row.before)} → {row.after === undefined ? "" : cells(row.after)}
          </b>
        )}
        {row?.result === undefined || row.result === "" ? null : <b>{row.result}.</b>}{" "}
        {row?.explanation}
      </p>
    </div>
  )
}
