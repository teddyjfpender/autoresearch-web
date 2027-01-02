import type { IbexChallenge } from "@/data/ibex/source"

/** How to take part, the frozen contract, and where this page's numbers come from. */
export function IbexDetails({ challenge }: { challenge: IbexChallenge }) {
  const { contract, source } = challenge
  const steps = [
    [
      "Check the toolchain and fetch the pinned Ibex",
      "python3 challenge.py doctor && python3 challenge.py setup",
    ],
    ["Qualify the formal harness (needs sv2v and Yosys)", "python3 challenge.py selftest"],
    [
      "Start a design under an architecture",
      "python3 challenge.py new alu carry-001 --architecture adder-restructure",
    ],
    [
      "Prove it equivalent first",
      "python3 challenge.py snapshot alu carry-001 && python3 challenge.py run alu carry-001 --formal-only",
    ],
    [
      "Measure it next to the reference (Nangate45 Liberty required)",
      "python3 challenge.py run alu carry-001 --synthesis",
    ],
    [
      "Record the evidence it printed",
      "python3 challenge.py record artifacts/alu/carry-001/<run-id>/evidence.json",
    ],
  ] as const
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
        <li className="text-sm leading-relaxed text-fg-faint">
          Edit only the track&apos;s RTL in your submission&apos;s own snapshot, write NOTES.md with
          the hypothesis and the cheapest falsifying check, and keep failed runs: they are evidence.
        </li>
      </ol>
      <dl className="space-y-4 text-sm">
        <div>
          <dt className="text-label">Repository</dt>
          <dd className="mt-1 text-fg-muted">
            {source.published && source.repo !== null
              ? source.repo
              : "Not public yet. This page is a snapshot of the local research checkout"}
            {source.dirty ? ", including uncommitted runs." : "."}
          </dd>
        </div>
        <div>
          <dt className="text-label">Contract</dt>
          <dd className="mt-1 text-fg-muted">
            <span className="font-mono">{contract.epoch}</span>: lowRISC Ibex at{" "}
            <span className="font-mono">{contract.upstream.commit.slice(0, 10)}</span>,{" "}
            {contract.upstream.configuration} configuration.
          </dd>
        </div>
        <div>
          <dt className="text-label">Measurement</dt>
          <dd className="mt-1 text-fg-muted">
            {contract.synthesis.cell_library}, {String(contract.synthesis.clock_constraint_ns)} ns
            clock, {contract.synthesis.stage}. Baseline and candidate always share a run.
          </dd>
        </div>
        <div>
          <dt className="text-label">Snapshot</dt>
          <dd className="mt-1 font-mono text-fg-muted">{source.commit?.slice(0, 10) ?? "—"}</dd>
        </div>
      </dl>
    </div>
  )
}
