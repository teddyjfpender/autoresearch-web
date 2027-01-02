import type { TurbineChallenge } from "@/data/turbine/source"

/** How to take part, and where this page's numbers come from. */
export function TurbineDetails({ challenge }: { challenge: TurbineChallenge }) {
  const steps = [
    ["Inspect the challenge", "make challenge"],
    ["Start from the three-rotor example", "examples/open-design/multi-stage.json"],
    ["Evaluate a proposal", "see docs/open-design.md for the operator and agent commands"],
  ] as const
  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <ol className="space-y-6">
        {steps.map(([title, command], i) => (
          <li key={title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
            <span className="font-display text-2xl text-fg-faint italic">{String(i + 1)}</span>
            <div>
              <p>{title}</p>
              <p className="mt-1 font-mono text-sm text-fg-muted">{command}</p>
            </div>
          </li>
        ))}
      </ol>
      <dl className="space-y-4 text-sm">
        <div>
          <dt className="text-label">Source</dt>
          <dd className="mt-1 text-fg-muted">
            axial-turbine-autoresearch, a local research repository (not yet public)
          </dd>
        </div>
        <div>
          <dt className="text-label">Snapshot</dt>
          <dd className="mt-1 font-mono text-fg-muted">
            {challenge.repositoryCommit.slice(0, 10)}
          </dd>
        </div>
        <div>
          <dt className="text-label">Designs</dt>
          <dd className="mt-1 text-fg-muted">
            {String(challenge.designs.length)} proposals, each drawn from its own specification
          </dd>
        </div>
      </dl>
    </div>
  )
}
