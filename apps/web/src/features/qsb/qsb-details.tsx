import type { QsbChallenge } from "@/data/qsb/source"

/** How to enter, and where this page's numbers come from. */
export function QsbDetails({ challenge }: { challenge: QsbChallenge }) {
  const steps = [
    ["Clone the research repository", "git clone https://github.com/teddyjfpender/qsb-research"],
    [
      "Write one design.json (schema qsb-design-v2, at most 4 KiB)",
      "mkdir -p challenge/submissions/my-design && $EDITOR challenge/submissions/my-design/design.json",
    ],
    ["Screen and score it", "challenge/run_ranked.sh challenge/submissions/my-design"],
    [
      "Deep-verify it if it would join the frontier",
      "challenge/run_ranked.sh challenge/submissions/my-design --deep",
    ],
    ["Read the board", "python3 challenge/leaderboard.py   # --dims split, --proven, --pending"],
  ] as const
  const { source, judge } = challenge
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
          Start with challenge/AGENT.md and challenge/MECHANISMS.md: they list the mechanisms not
          yet tried.
        </li>
      </ol>
      <dl className="space-y-4 text-sm">
        <div>
          <dt className="text-label">Repository</dt>
          <dd className="mt-1">
            <a
              href={challenge.repo}
              target="_blank"
              rel="noreferrer"
              className="text-fg-muted underline-offset-4 hover:underline"
            >
              {source.repo}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-label">Read from</dt>
          <dd className="mt-1 text-fg-muted">
            <span className="font-mono">{source.commit.slice(0, 10)}</span>
            {source.published
              ? null
              : " plus uncommitted work: the challenge, its runs and the Lean model are not on GitHub yet."}
          </dd>
        </div>
        <div>
          <dt className="text-label">Judge</dt>
          <dd className="mt-1 text-fg-muted">
            <span className="font-mono">{judge.name}</span>, manifest{" "}
            <span className="font-mono">{judge.digest}</span>. Only its runs are ranked. Runs under
            an archived release are shown, labelled and unranked, until the current judge re-runs
            them.
          </dd>
        </div>
      </dl>
    </div>
  )
}
