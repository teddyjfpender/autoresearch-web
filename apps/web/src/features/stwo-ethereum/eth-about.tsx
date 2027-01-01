/** What is proven, what the clock covers, and why the score is end to end. */
export function EthAbout() {
  const blocks: [string, string][] = [
    [
      "What is proven",
      "Each ticket is one real Ethereum mainnet block with the state it touches. An RV64 guest built on evmone re-executes it and outputs 43 bytes committing to the result. Stwo proves that execution in shards, proves the service work beside it, and folds every proof into one recursive root.",
    ],
    [
      "What the clock covers",
      "A ticket is one block's input: the block itself plus a witness of the state it reads, about 2 to 15 MB. The root is the single recursive proof that every shard proof folds into. The clock runs from an unseen ticket arriving to its root being published. That spans guest execution, admission (planning and installing what this block needs, from nothing preinstalled), GPU proving of native proofs, leaves and folds, and publication. Verification by an independent CPU receiver runs separately and must accept every root, but is not timed in the score.",
    ],
    [
      "Why the whole path",
      "In the reference release, the only run with a recorded split, proving is 59% of the time and admission 35%. Scoring the mean ticket-to-root time means a kernel speedup, an admission cut and a smarter shard plan all count in the same unit, and none of them can hide a cost in another stage.",
    ],
    [
      "The fifteen blocks",
      "From 5.4 to 58.9 million gas and 60 to 641 transactions. The three with the most guest steps need 38 to 45 execution shards and once did not fit one card's memory; a submission has to prove all fifteen to score, so fitting the large blocks is part of the task.",
    ],
    [
      "How a round is judged",
      "Submissions are pull requests to the challenge repository against the pinned Stwo-Zig commit. Once a day reviewed heads are frozen, applied together to upstream main and run as one paired train on a prepared GPU fleet. A claim needs a freshly accepted control on the same hardware.",
    ],
    [
      "Hardware",
      "Four eligible classes, reported separately: one or two RTX PRO 6000 Blackwells, and two or four GeForce RTX 5090s. Complete baskets so far ran on one or two RTX PRO 6000s. Mixed fleets, other models and a single 5090 do not count.",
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
        Scope: the native OM31 and outer profiles used here carried a false whole-protocol security
        qualification flag, so these timings are a public workload reference for performance
        research, not a certified security level. Only complete baskets are scored: all 15 blocks,
        timed from ticket to root. Incomplete ones are listed under Rounds.
      </p>
    </div>
  )
}
