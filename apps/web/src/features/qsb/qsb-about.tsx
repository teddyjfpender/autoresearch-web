import { formatNumber } from "@autoresearch/ui/lib/format"

import type { QsbChallenge } from "@/data/qsb/source"

/** What a quantum-safe Bitcoin spend is, why its cost matters, and how the judge scores one. */
export function QsbAbout({ challenge }: { challenge: QsbChallenge }) {
  const { judge, configA, redteam } = challenge
  const floors = judge.admissible
  const blocks: [string, string][] = [
    [
      "Quantum-safe, with no soft fork",
      "Bitcoin's signatures are ECDSA, which a large quantum computer running Shor's algorithm could forge. QSB (Avihu Levy, building on Robin Linus' Binohash) protects a spend using only today's consensus rules: a legacy script carries a one-time hash-based signature, and the transaction is pinned by a puzzle whose security rests on hash functions alone.",
    ],
    [
      "The hash-to-signature puzzle",
      "The script hashes a key derived from the transaction and reads the output as a DER-encoded ECDSA signature. A random hash rarely parses as one, so finding a spend that does is a proof of work. Grinding that search on a GPU is how the honest spender pays; an attacker who wants to swap the transaction has to redo it many times over.",
    ],
    [
      "Why cost matters",
      `A spend costs on-chain fees for a large script plus GPU time to find the puzzle solutions. The paper's Config A takes ${formatNumber(configA.gpuHours, 1)} RTX 4090-hours on Layr's tuned kernels for ${formatNumber(configA.preimageBits, 1)} bits. Cheaper spends at the same security make quantum-safe coins practical to move.`,
    ],
    [
      "How it is judged",
      `A submission is one design.json in a fixed design language. The judge builds the script itself, computes its security, audits it against an adaptive attacker, replays every verdict in Bitcoin Core and a Lean model, and prices the spend at ${String(judge.feeSatPerVbyte)} sat/vB plus ${String(judge.gpuSatsPerHour)} sats per RTX 4090-hour. Designs must clear ${String(floors.min_preimage_bits)} bits 2nd-preimage, ${String(floors.min_quantum_bits)} quantum and ${String(floors.min_collision_bits)} collision.`,
    ],
    [
      "What counts as a win",
      "There is no single score. A design improves the board if no deep-verified design costs no more and gives no fewer bits: a new frontier point, a design in an empty gap, or a family whose bits move from audited to proven in Lean. Only deep-verified runs under the current judge count.",
    ],
    [
      "Where the open ground is",
      "Parameter search is close to saturated; further gains need new mechanisms. The clearest target is the gap between the best two-stage and the cheapest three-stage design on the judged board: a cheap partial third stage would fill it. Hand-built three-stage tiers C and D (108.0 and 111.8 bits) exist in the security menu, but none has passed the current judge yet.",
    ],
  ]
  return (
    <div className="space-y-10">
      <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
        {blocks.map(([title, body]) => (
          <section key={title}>
            <h3 className="text-xl tracking-[-0.02em]">{title}</h3>
            <p className="mt-3 leading-relaxed text-fg-muted">{body}</p>
          </section>
        ))}
      </div>
      <p className="border-t border-line pt-4 text-sm text-fg-faint">
        Caveats: every frontier design&apos;s bits are audited, not yet proven in Lean. At{" "}
        {String(judge.feeSatPerVbyte)} sat/vB fees are most of the cost, so rankings by sats depend
        on the frozen fee rate and GPU price. Config A was measured but never run through the judge,
        so it compares on GPU-hours and bits only. The judge&apos;s red-team suite passes{" "}
        {String(redteam.ok)} of {String(redteam.cases)} cases.
      </p>
    </div>
  )
}
