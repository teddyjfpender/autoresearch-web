import type { StwoEthereumChallenge } from "@/data/stwo-ethereum/source"

/** How to take part, the fixed setup, and where this page's data comes from. */
export function EthDetails({ challenge }: { challenge: StwoEthereumChallenge }) {
  const { source } = challenge
  const steps = [
    ["Check out the pinned engine", "python3 challenge.py setup"],
    [
      "Download and check the 15 block tickets",
      "python3 challenge.py inputs && python3 challenge.py cases",
    ],
    [
      "Check guest semantics without a GPU",
      "python3 challenge.py check-guest workspace/host/client-evmone-host",
    ],
    [
      "Pick a track and open a typed issue",
      "performance, peer validation, software bug or soundness",
    ],
    ["Open a pull request", "Reviewed heads are batched once a day into one paired GPU train"],
  ] as const
  const facts: [string, string][] = [
    ["Metric", "Arithmetic mean of 15 ticket-to-root times, every root accepted"],
    ["Blocks", "15 Ethereum mainnet blocks, 5.4 to 58.9 Mgas"],
    ["Hardware classes", challenge.classes.map((c) => `${String(c.count)}× ${c.gpu}`).join(", ")],
    ["Engine", `Stwo-Zig at ${source.starterCommit.slice(0, 10)}`],
  ]
  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <ol className="space-y-6">
        {steps.map(([title, command], i) => (
          <li key={title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span className="font-display text-2xl text-fg-faint italic">{String(i + 1)}</span>
            <div className="min-w-0">
              <p>{title}</p>
              <p className="mt-1 font-mono text-sm break-words text-fg-muted">{command}</p>
            </div>
          </li>
        ))}
        <li className="pl-11">
          {source.repoPublic ? (
            <a
              href={challenge.repo}
              target="_blank"
              rel="noreferrer"
              className="text-accent underline decoration-accent/40 underline-offset-4"
            >
              The challenge repository
            </a>
          ) : (
            "The challenge repository"
          )}{" "}
          <span className="text-fg-muted">
            has the submission guide, the review process and the hardware runbook.
            {source.repoPublic ? null : " It is private for now, so these steps need access."}
          </span>
        </li>
      </ol>
      <dl className="space-y-4 text-sm">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-label">{label}</dt>
            <dd className="mt-1 text-fg-muted">{value}</dd>
          </div>
        ))}
        <div>
          <dt className="text-label">Read from</dt>
          <dd className="mt-1 text-fg-muted">
            The challenge repository at{" "}
            <span className="font-mono">{source.commit.slice(0, 10)}</span> and its PR #6. Refresh
            with <span className="font-mono">scripts/import-stwo-ethereum.py</span>.
          </dd>
        </div>
      </dl>
    </div>
  )
}
