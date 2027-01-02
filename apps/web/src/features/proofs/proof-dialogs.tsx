"use client"

import { X } from "lucide-react"
import { useEffect, useRef, type ReactNode } from "react"

import { tourFragment, type Tour } from "./claim"
import { ClaimLink, intoView } from "./claim-reading"
import { placeIn } from "./course"
import type { Course } from "./reading"
import { travel } from "./viewer"

function Dialog({
  label,
  onClose,
  children,
}: {
  label: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => {
      dialog?.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className="proof-dialog"
      aria-label={label}
      onClose={({ currentTarget }) => {
        if (!currentTarget.open) onClose()
      }}
    >
      <div>
        <h2>{label}</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={() => {
            ref.current?.close()
          }}
        >
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** What opens below the edge of the dialog comes into view. */
const showWhole = ({ currentTarget }: { currentTarget: HTMLDetailsElement }) => {
  if (currentTarget.open) intoView(currentTarget)
}

/** The whole course on one page: nine questions in order, and what else there is to read. */
export function Contents({
  course,
  tours,
  labelOf,
  at,
  part,
  onOpen,
  onClose,
}: {
  course: Course
  tours: readonly Tour[]
  labelOf: (id: string) => string
  /** The claim that is open, or the last one that was. */
  at: string | undefined
  /** The part to open, where it is not the one of that claim. */
  part: string | undefined
  onOpen: (id: string) => void
  onClose: () => void
}) {
  const shown = part ?? (at === undefined ? undefined : placeIn(course, at).part?.id)
  const go = (id: string) => {
    onClose()
    onOpen(id)
  }
  const link = (id: string) => (
    <ClaimLink id={id} onOpen={go}>
      {labelOf(id)}
    </ClaimLink>
  )
  return (
    <Dialog label="Contents" onClose={onClose}>
      <p>
        Nine short parts, in order. Each claim comes after the ones it rests on. You need no Lean to
        begin.
      </p>
      {course.parts.map(({ id, title, question, claims }, index) => (
        <details key={id} onToggle={showWhole} name="proof-contents" open={shown === id}>
          <summary>
            <span>{String(index + 1)}</span>
            <b>{title}</b>
            <span>{question}</span>
            <small>{String(claims.length)}</small>
          </summary>
          <ol>
            {claims.map((claim) => (
              <li key={claim} aria-current={claim === at ? "true" : undefined}>
                {link(claim)}
              </li>
            ))}
          </ol>
        </details>
      ))}
      <details onToggle={showWhole} name="proof-contents">
        <summary>
          <span />
          <b>Further reading</b>
          <span>More claims, and two pairs to compare</span>
          <small>{String(course.further.length + course.comparisons.length)}</small>
        </summary>
        <ul>
          {course.further.map(({ id, why }) => (
            <li key={id}>
              {link(id)} {why}
            </li>
          ))}
          {course.comparisons.map(({ title, ids, text }) => (
            <li key={title}>
              {link(ids[0] ?? "")} {title} {text}
            </li>
          ))}
        </ul>
      </details>
      <details onToggle={showWhole} name="proof-contents">
        <summary>
          <span />
          <b>Guided tours</b>
          <span>From a result down to what it rests on</span>
          <small>{String(tours.length)}</small>
        </summary>
        <ul data-short="">
          {tours.map(({ title, steps }, index) => {
            const href = tourFragment(index, 0, steps[0] ?? "")
            return (
              <li key={title}>
                <a
                  href={href}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey) return
                    event.preventDefault()
                    onClose()
                    travel(href)
                  }}
                >
                  {title}
                </a>{" "}
                {String(steps.length)} steps.
              </li>
            )
          })}
        </ul>
      </details>
    </Dialog>
  )
}

/** Enough to read a first proof and its diagram. */
export function Help({ onClose }: { onClose: () => void }) {
  return (
    <Dialog label="How to read a proof" onClose={onClose}>
      <dl>
        <div>
          <dt>The statement</dt>
          <dd>
            What is claimed. The parts in round brackets are given. Names in curly brackets are
            values that Lean works out by itself. What follows the colon after all the brackets is
            what then holds.
          </dd>
        </div>
        <div>
          <dt>The proof</dt>
          <dd>
            What follows <code>:=</code>. It is a list of steps, and each changes what is left to
            show until nothing is.
          </dd>
        </div>
        <div>
          <dt>The formula</dt>
          <dd>
            The same statement as a mathematician would write it. It was written for this site. Lean
            checked the code, and not the formula.
          </dd>
        </div>
        <div>
          <dt>Words and signs</dt>
          <dd>
            Point at a word such as <code>intro</code>, or a sign such as <code>∀</code>, to see
            what it does.
          </dd>
        </div>
        <div>
          <dt>Names</dt>
          <dd>An underlined name opens what it stands for, right under its line.</dd>
        </div>
        <div>
          <dt>What Lean checked</dt>
          <dd>
            Every step of the code. It did not check the notes or the formulas, which are a guide
            written for this site, and it cannot tell whether a statement is the one you care about.
          </dd>
        </div>
        <div>
          <dt>The diagram</dt>
          <dd>
            The filled box is the claim. Lines lead to what its proof uses, and a dashed line goes
            through a small helper. Choose a box to go there. R marks a box that is drawn twice, and
            +2 says that two more links are not drawn. Drag to move, pinch to zoom.
          </dd>
        </div>
      </dl>
    </Dialog>
  )
}
