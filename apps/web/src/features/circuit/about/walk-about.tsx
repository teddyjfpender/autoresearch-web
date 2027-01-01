"use client"

import { cn } from "@autoresearch/ui/lib/cn"
import { useState, type ReactNode } from "react"

import { InsideBoxes } from "./walk/inside"
import { WalkLine } from "./walk/live"
import { STATIONS, TOTAL_CHIPS } from "./walk/model"
import "./walk/walk.css"

function Section({
  index,
  title,
  children,
}: {
  index: string
  title: string
  children: ReactNode
}) {
  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-14">
      <div>
        <p className="text-label">{index}</p>
        <h3 className="mt-3 text-2xl tracking-tight sm:text-3xl">{title}</h3>
      </div>
      <div className="max-w-2xl space-y-4 text-fg-muted">{children}</div>
    </section>
  )
}

/** What each gate does, and what it costs in qubits and Toffolis. */
const STATION_NOTES: Record<
  (typeof STATIONS)[number]["key"],
  { does: string; qubits: string; toffolis: string }
> = {
  prepare: {
    does: "Loads the index register into a superposition over the Hamiltonian's terms, each weighted by the square root of its coefficient's size. The weights are read from a table, the QROM, one entry at a time.",
    qubits: "Index register, plus the QROM's output register that holds the looked-up data.",
    toffolis:
      "The most. A table lookup costs about one Toffoli per entry, and FeMoco's tables are large.",
  },
  select: {
    does: "Reads the index and applies the matching term to the 108 system qubits. Every branch of the superposition gets its own term at once.",
    qubits: "The 108-qubit system register, plus the index and a little control workspace.",
    toffolis:
      "A share that grows with the number of terms it must step through, and with the system size.",
  },
  unprepare: {
    does: "Runs PREPARE backwards. The index register and the looked-up data go back to all zeros, so the workspace can be reused.",
    qubits:
      "Frees the QROM output register again: peak qubits are reached between PREPARE and here.",
    toffolis:
      "Fewer than PREPARE: a lookup can be erased by measuring it and fixing phases, at roughly the square root of its cost.",
  },
  reflect: {
    does: "Flips the sign of every index state except all-zeros. This one reflection turns the block encoding into the walk, whose phases encode the energies.",
    qubits: "Only the index register, and a qubit or two of workspace.",
    toffolis: "Very few: about one per index qubit.",
  },
}

/**
 * The FeMoco challenge's second explainer: what the walk step being scored actually does, drawn
 * as the qubits themselves changing gate by gate, with prose on Hamiltonians, block encodings
 * and why a cheaper step makes the whole energy calculation cheaper.
 */
export function WalkAbout() {
  const [station, setStation] = useState(0)

  return (
    <div className="space-y-16 py-4 sm:space-y-24">
      <header className="max-w-3xl">
        <h2 className="text-3xl tracking-tight sm:text-4xl">
          What the walk step does to its qubits, one gate at a time
        </h2>
        <p className="mt-4 text-lg text-fg-muted">
          The circuits on this board all build the same thing: one controlled step of a qubitized
          quantum walk for FeMoco&apos;s Hamiltonian. Phase estimation repeats that step many times
          to read out the molecule&apos;s ground-state energy. Here is the step drawn as its wires,
          with the qubits changing as each gate acts on them.
        </p>
      </header>

      <Section index="01 · The Hamiltonian" title="An energy operator made of many small terms">
        <p>
          A molecule&apos;s Hamiltonian is the rule that gives the energy of any arrangement of its
          electrons: how they move between orbitals, and how strongly they repel one another. Its
          lowest possible value, the ground-state energy, is what the chemistry needs.
        </p>
        <p>
          On a quantum computer the Hamiltonian is written as a weighted sum of simple pieces, each
          one an operation on the 108 qubits with a number in front of it. FeMoco has a very large
          number of such terms. Their total size, the sum of the absolute values of the
          coefficients, is called λ (lambda), and it sets the scale of everything below. Factorized
          forms of the Hamiltonian, such as double factorization or tensor hypercontraction,
          compress the terms into tables of numbers that the circuit looks up as it runs.
        </p>
      </Section>

      <section className="space-y-6">
        <WalkLine onStation={setStation} />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STATIONS.map((item, k) => {
            const note = STATION_NOTES[item.key]
            return (
              <li
                key={item.key}
                aria-current={station === k ? "step" : undefined}
                className={cn(
                  "rounded-xl border p-4 text-sm transition-colors duration-300",
                  station === k ? "border-line-strong bg-surface" : "border-line",
                )}
              >
                <p className="font-mono text-[11px] text-fg-faint">
                  {String(k + 1).padStart(2, "0")} · {item.name}
                </p>
                <p className="mt-2 text-fg">{note.does}</p>
                <dl className="mt-3 space-y-2 text-fg-muted">
                  <div>
                    <dt className="font-mono text-[11px] text-fg-faint">Qubits</dt>
                    <dd>{note.qubits}</dd>
                  </div>
                  <div>
                    <dt className="font-mono text-[11px] text-fg-faint">Toffolis</dt>
                    <dd>{note.toffolis}</dd>
                  </div>
                </dl>
              </li>
            )
          })}
        </ol>
        <p className="max-w-3xl text-xs text-fg-faint">
          Each rail is a wire and the puck at its start is that qubit&apos;s state now: hollow for
          0, filled for 1, grey in superposition. From the back: the 3-qubit index register with its
          amplitudes as bars beside it, the lookup&apos;s output register (QROM out, live only
          between PREPARE and PREPARE†), 8 of the 108 system qubits, and the phase-estimation
          control qubit (PE). Green marks whatever the current gate is changing. SELECT is shown one
          branch of the index at a time, as its unary iteration visits them. The table is a toy of
          six terms and {TOTAL_CHIPS} chips: the stacks show the order of the costs, not
          FeMoco&apos;s counts, whose tables are far larger.
        </p>
      </section>

      <Section index="02 · The block encoding" title="Putting a Hamiltonian inside a circuit">
        <p>
          A quantum circuit can only apply reversible, length-preserving operations, and a
          Hamiltonian is neither. The trick is a block encoding: add a few extra qubits, the index
          register, and build a circuit that acts like H/λ on the system whenever the index starts
          and ends at zero.
        </p>
        <p>
          PREPARE, SELECT and PREPARE† are that circuit. PREPARE spreads the index over every term
          in proportion to its weight, SELECT applies whichever term the index names, and PREPARE†
          gathers the index back. The part of the result where the index has returned to zero is
          exactly the weighted sum of all the terms, the Hamiltonian, divided by λ.
        </p>
      </Section>

      <Section index="03 · The walk" title="One reflection turns it into a walk">
        <p>
          Repeating a block encoding does not by itself give anything clean to measure: the index
          drifts away from zero. Adding a reflection about the all-zero index state fixes that. With
          it, the four gates make a walk operator W that, for each energy E of the molecule, acts as
          a rotation by the angle arccos(E/λ). This is qubitization. No approximation is involved;
          the energies are written into W exactly.
        </p>
        <p>
          Quantum phase estimation then reads those phases out. It applies W over and over, each
          application controlled by a qubit in a phase register, and the phase register ends up
          holding the binary digits of arccos(E/λ). That is why the scored circuit is a{" "}
          <em>controlled</em> walk step: the PE wire at the back of the drawing.
        </p>
      </Section>

      <Section index="04 · The cost" title="A cheaper step makes the whole calculation cheaper">
        <p>
          To pin the energy down to an accuracy ε, phase estimation needs on the order of λ/ε
          applications of W. Chemical accuracy for FeMoco means that number is very large, so the
          step is repeated many times and its cost multiplies straight into the total.
        </p>
        <p>
          The total Toffoli count is therefore the number of steps times the Toffolis per step, and
          the machine must hold the step&apos;s peak qubits the whole time. Making one step cheaper,
          in Toffolis or in qubits, makes the entire energy calculation cheaper by the same factor.
          The two can be traded: a lookup reads several entries at once if it is given more output
          qubits, cutting Toffolis while adding qubits. The score, Toffolis × qubits, prices exactly
          that trade.
        </p>
      </Section>

      <section className="space-y-6">
        <div className="max-w-3xl">
          <p className="text-label">05 · Inside the boxes</p>
          <h3 className="mt-3 text-2xl tracking-tight sm:text-3xl">
            What PREPARE, SELECT and PREPARE† are made of
          </h3>
          <div className="mt-4 space-y-4 text-fg-muted">
            <p>
              Each block in the walk step is itself a small circuit. PREPARE uses coherent alias
              sampling: spread the index evenly, look up a keep threshold and an alternative for
              each entry, compare the threshold with a random register, and swap in the alternative
              where the test says so. SELECT steps through the index values with a chain of
              Toffolis, applying each term&apos;s Pauli string as it goes. PREPARE† undoes PREPARE,
              but erases the lookup by measurement, which costs far less.
            </p>
            <p>
              The drawing is toy-sized: six entries, a 3-qubit index, 2-bit thresholds.
              FeMoco&apos;s circuits use tensor-hypercontraction or double-factorized versions of
              the same idea, with far larger tables, which is why the lookup dominates the Toffoli
              count.
            </p>
          </div>
        </div>
        <InsideBoxes />
      </section>

      <footer className="border-t border-line pt-6 text-xs text-fg-faint">
        <p className="text-label">Sources</p>
        <ul className="mt-3 space-y-1.5">
          <li>
            G. H. Low, I. L. Chuang, Hamiltonian simulation by qubitization, Quantum 3, 163 (2019).
          </li>
          <li>
            R. Babbush, C. Gidney, D. W. Berry, N. Wiebe, J. McClean, A. Paler, A. Fowler, H. Neven,
            Encoding electronic spectra in quantum circuits with linear T complexity, Phys. Rev. X
            8, 041015 (2018).
          </li>
          <li>
            D. W. Berry, C. Gidney, M. Motta, J. R. McClean, R. Babbush, Qubitization of arbitrary
            basis quantum chemistry leveraging sparsity and low rank factorization, Quantum 3, 208
            (2019).
          </li>
          <li>
            J. Lee, D. W. Berry, C. Gidney, W. J. Huggins, J. R. McClean, N. Wiebe, R. Babbush, Even
            more efficient quantum computations of chemistry through tensor hypercontraction, PRX
            Quantum 2, 030305 (2021).
          </li>
          <li>
            The drawing is built with the Anatomy isometric kit (MIT licence). Its six-entry table
            and chip counts are illustrative.
          </li>
        </ul>
      </footer>
    </div>
  )
}
