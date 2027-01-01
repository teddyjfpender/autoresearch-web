import type { IbexChallenge } from "@/data/ibex/source"

/** What the challenge is, how a design is checked and how it is scored, in plain words. */
export function IbexAbout({ challenge }: { challenge: IbexChallenge }) {
  const { contract } = challenge
  const blocks: [string, string][] = [
    [
      "A real CPU, not a toy circuit",
      `Ibex is lowRISC's production 32-bit RISC-V core. The challenge pins it at commit ${contract.upstream.commit.slice(0, 7)} in its ${contract.upstream.configuration} configuration (RV32IMC, two pipeline stages, flip-flop register file) and asks for implementations that use less silicon and close timing with more room, without changing what the core computes.`,
    ],
    [
      "Proof before score",
      "Nothing is measured until it is proven equivalent. An ALU candidate must match Ibex's ALU on every input and all five outputs, by SAT. A multiplier candidate must match cycle for cycle, outputs and handshakes, under an unbounded sequential proof from reset. Then the whole core must still build.",
    ],
    [
      "Three tracks, in order",
      "The ALU first, then the fast multiplier and divider, and only then the pipeline. Pipeline changes alter scheduling, so they need an ISA-level refinement proof and comparable programs; until that harness exists the pipeline track is research only, and nothing in it is ranked.",
    ],
    [
      "How a design is scored",
      `Baseline and candidate are synthesised in the same run against the same ${contract.synthesis.cell_library} library and a ${String(contract.synthesis.clock_constraint_ns)} ns clock. The score is area × delay against the reference: I = (A_ref · D_ref) / (A_cand · D_cand), above 1 is better. A is mapped area in kGE; D is the OpenSTA critical-path proxy.`,
    ],
    [
      "What the numbers are not",
      "They are mapped synthesis, before placement and routing, so they are a proxy for silicon, not a tape-out result. Power is not measured yet, and program-level ISA regressions are not run. The page says exactly which gate each design passed.",
    ],
    [
      "A front, not one number",
      "Area and timing trade against each other, so the board keeps every design that no other design beats on both, rather than one weighted score. A smaller core with a slightly longer path can sit on the front next to a faster, larger one.",
    ],
  ]
  return (
    <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
      {blocks.map(([title, body]) => (
        <section key={title}>
          <h3 className="text-xl tracking-[-0.02em]">{title}</h3>
          <p className="mt-3 leading-relaxed text-fg-muted">{body}</p>
        </section>
      ))}
    </div>
  )
}
