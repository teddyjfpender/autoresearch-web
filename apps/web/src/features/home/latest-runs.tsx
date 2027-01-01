import { Avatar } from "@autoresearch/ui/components/avatar"
import { ArrowUpRight } from "lucide-react"

import {
  isVerified,
  submissionResults,
  type StwoEthereumChallenge,
} from "@/data/stwo-ethereum/source"
import { formatDate } from "@/lib/dates"
import { routes } from "@/lib/routes"

/** The newest runs on the open mission, by the people who made them. */
export function LatestRuns({ challenge }: { challenge: StwoEthereumChallenge }) {
  const latest = submissionResults(challenge)
    .toSorted((a, b) => b.head.recordedAt.localeCompare(a.head.recordedAt))
    .slice(0, 2)
  if (latest.length === 0) return null
  return (
    <div className="mt-5 lg:max-[1439px]:hidden">
      <h3 className="text-sm text-fg-faint">Latest runs on one card</h3>
      <ul className="mt-2 border-b border-line">
        {latest.map(({ submission, head, authors }) => (
          <li key={submission.id} className="border-t border-line">
            <a
              href={submission.url ?? routes.challengeSection(challenge.slug, "rounds")}
              className="group/run -mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-2 py-2.5 text-sm transition-colors hover:bg-bg-raised"
            >
              <Avatar name={authors[0]?.login ?? "?"} src={authors[0]?.avatarUrl} />
              <span className="min-w-0">
                <span className="block truncate">
                  {authors.map((author) => `@${author.login}`).join(", ")}
                </span>
                <span className="block truncate text-xs text-fg-faint">
                  {head.label} · {formatDate(head.recordedAt)} ·{" "}
                  {isVerified(submission) ? "verified" : "not verified yet"}
                </span>
              </span>
              <span className="tabular">{head.mean.toFixed(2)} s</span>
              <ArrowUpRight className="size-3.5 text-fg-faint transition-transform duration-200 group-hover/run:translate-x-0.5 group-hover/run:-translate-y-0.5" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
