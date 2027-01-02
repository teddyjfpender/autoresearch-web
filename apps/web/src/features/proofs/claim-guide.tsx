"use client"

import { useState, type MouseEvent } from "react"

import { fragmentOf, tourFragment, type Tour } from "./claim"
import { ClaimLink, intoView } from "./claim-reading"
import { placeIn, rootOf, tourOf } from "./course"
import type { Course, Reading } from "./reading"

/** A step of a tour, which takes the place of the course while the reader is on it. */
export interface Walk {
  /** What to look for here. The diagram says it already, so this is for a claim that is read. */
  why: string | undefined
  isLast: boolean
  before: { name: string; href: string } | undefined
  after: { name: string; href: string } | undefined
}

/** What a claim says, why it is worth knowing and where it stops, in plain words. */
export function ClaimGuide({
  id,
  reading,
  doc,
  course,
  tours,
  labelOf,
  cameFrom,
  walk,
  onBack,
  onOpen,
}: {
  id: string
  /** Missing for a declaration that is not on the map. */
  reading: Reading | undefined
  /** The comment beside such a declaration in the source. */
  doc: string | undefined
  course: Course
  tours: readonly Tour[]
  labelOf: (id: string) => string
  /** The claim that a name was followed from. */
  cameFrom: string | undefined
  walk: Walk | undefined
  onBack: () => void
  onOpen: (id: string) => void
}) {
  const { part, why } = placeIn(course, id)
  const guide = reading?.guide
  const more = course.further
    .map((item) => item.id)
    .filter((other) => other !== id && part !== null && rootOf(course, labelOf, other) === id)
  const isLast = part !== null && part.step === part.claims.length - 1
  const at = isLast ? tourOf(tours, part.claims) : -1
  const tour = tours[at]
  // The last step of a tour asks a question of its own beside the drawing.
  const isAsked = walk?.isLast === true && walk.why === undefined
  return (
    <div className="guide">
      {cameFrom === undefined || reading === undefined ? null : (
        <p>
          <ClaimLink id={cameFrom} onOpen={onBack}>
            {`← Back to ${labelOf(cameFrom)}`}
          </ClaimLink>
        </p>
      )}
      {walk?.why === undefined ? null : <p className="guide-why">{walk.why}</p>}
      {part === null || walk !== undefined ? null : (
        <p className="guide-place">
          <span aria-hidden="true">
            {part.claims.map((other, index) => (
              <i key={other} data-done={index <= part.step ? "" : undefined} />
            ))}
          </span>
          {String(part.step + 1)} of {String(part.claims.length)}
        </p>
      )}
      {why === undefined || walk !== undefined ? null : <p>{why}</p>}
      {guide === undefined ? (
        <>
          <h3>A helper</h3>
          <p>{doc === undefined || doc === "" ? "It has no notes of its own." : doc}</p>
        </>
      ) : (
        <>
          <h3>In plain words</h3>
          <p>{guide.says}</p>
          <h3>Why it matters</h3>
          <p>{guide.matters}</p>
          <h3>What it does not say</h3>
          <p>{guide.not}</p>
          {isAsked ? null : <Check key={id} {...guide.check} />}
        </>
      )}
      {walk !== undefined ||
      (more.length === 0 && reading?.also === undefined && tour === undefined) ? null : (
        <>
          <h3>See also</h3>
          <ul>
            {tour === undefined ? null : (
              <li>
                <a href={tourFragment(at, 0, tour.steps[0] ?? id)}>{tour.title}</a> A guided tour.{" "}
                {tour.intro}
              </li>
            )}
            {more.map((other) => (
              <li key={other}>
                <ClaimLink id={other} onOpen={onOpen}>
                  {labelOf(other)}
                </ClaimLink>{" "}
                Further reading.
              </li>
            ))}
            {reading?.also === undefined ? null : (
              <li>
                <ClaimLink id={reading.also.id} onOpen={onOpen}>
                  {labelOf(reading.also.id)}
                </ClaimLink>{" "}
                {reading.also.text}
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  )
}

/** The button that was pressed has gone, so the focus moves on to the answer. */
const reveal = (element: HTMLElement | null) => {
  element?.focus({ preventScroll: true })
  intoView(element)
}

/** One question, and its answer when the reader wants it. */
function Check({ question, answer }: { question: string; answer: string }) {
  const [isShown, setIsShown] = useState(false)
  return (
    <div>
      <h3>Check yourself</h3>
      <p>{question}</p>
      {isShown ? (
        <p ref={reveal} className="guide-answer" tabIndex={-1}>
          {answer}
        </p>
      ) : (
        <button
          type="button"
          onClick={() => {
            setIsShown(true)
          }}
        >
          Show the answer
        </button>
      )}
    </div>
  )
}

/** The way through the course, always in view, and the prompt for whoever works with an agent. */
export function CourseSteps({
  id,
  course,
  labelOf,
  from,
  walk,
  isRoute,
  prompt,
  onOpen,
  onTravel,
}: {
  id: string
  course: Course
  labelOf: (id: string) => string
  /** Where a declaration off the map was reached from. */
  from: string
  walk: Walk | undefined
  /** A planned route has buttons of its own for the way ahead. */
  isRoute: boolean
  prompt: string
  onOpen: (id: string) => void
  /** Opens the next place on a tour, which has an address of its own. */
  onTravel: (href: string) => void
}) {
  const [isCopied, setIsCopied] = useState(false)
  const { part, before, after, why } = placeIn(course, id)
  const root = why === undefined ? from : (rootOf(course, labelOf, id) ?? from)
  const way = part === null ? root : after
  const isNewPart = part !== null && part.step === part.claims.length - 1
  const click = (go: () => void) => (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    go()
  }
  const follow = (to: string) =>
    click(() => {
      onOpen(to)
    })
  const step = ({ href }: { href: string }) => ({
    href,
    onClick: click(() => {
      onTravel(href)
    }),
  })
  if (walk !== undefined)
    return (
      <div className="course-steps">
        {walk.after === undefined ? (
          <p>That was the last step of the tour.</p>
        ) : (
          <a className="course-next" {...step(walk.after)}>
            Next on the tour: {walk.after.name} →
          </a>
        )}
        <div>
          {walk.before === undefined ? (
            <span />
          ) : (
            <a {...step(walk.before)}>← {walk.before.name}</a>
          )}
          <a href={fragmentOf(id)} onClick={follow(id)}>
            Leave the tour
          </a>
        </div>
      </div>
    )
  return (
    <div className="course-steps">
      {isRoute ? null : way === undefined ? (
        <p>That was the last claim. You have seen the whole course.</p>
      ) : (
        <a className="course-next" href={fragmentOf(way)} onClick={follow(way)}>
          {part === null ? "Back to" : isNewPart ? "Next part" : "Next"}: {labelOf(way)}{" "}
          {part === null ? "" : "→"}
        </a>
      )}
      <div>
        {isRoute ? (
          <a href={fragmentOf(id)} onClick={follow(id)}>
            Leave the route
          </a>
        ) : before === undefined ? (
          <span />
        ) : (
          <a href={fragmentOf(before)} onClick={follow(before)}>
            ← {labelOf(before)}
          </a>
        )}
        <button
          type="button"
          disabled={prompt === ""}
          onClick={() => {
            void navigator.clipboard.writeText(prompt).then(() => {
              setIsCopied(true)
              window.setTimeout(() => {
                setIsCopied(false)
              }, 2200)
            })
          }}
        >
          <span aria-live="polite">{isCopied ? "Copied" : "Copy a prompt for an agent"}</span>
        </button>
      </div>
    </div>
  )
}
