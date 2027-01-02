import { ArrowUpRight } from "lucide-react"
import type { Route } from "next"

import { SectionLink } from "../site/section-link"

export interface MissionFact {
  label: string
  value: string
  hint?: string
  /** Marks the fact as the one to act on, e.g. the next target. */
  emphasis?: boolean
}

/**
 * The header's side panel: the few facts a visitor needs before taking part (who holds the
 * record, how much has been tried, what to aim for) and the way in. It keeps the same rows on
 * every track, so switching tracks never moves the layout.
 */
export function MissionFacts({ facts, href }: { facts: readonly MissionFact[]; href: Route }) {
  return (
    <div className="rounded-2xl border border-line bg-bg-raised/60 p-5">
      <dl className="divide-y divide-line">
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-3 py-3 first:pt-0"
          >
            <dt className="text-xs text-fg-faint">{fact.label}</dt>
            <dd className="min-w-0">
              <p
                title={fact.value}
                className={fact.emphasis === true ? "truncate text-accent" : "truncate text-fg"}
              >
                {fact.value}
              </p>
              {fact.hint === undefined ? null : (
                <p className="mt-0.5 truncate text-xs text-fg-faint">{fact.hint}</p>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <SectionLink
        href={href}
        className="group/cta mt-2 flex items-center justify-between rounded-lg bg-accent px-4 py-3 text-sm font-[560] text-accent-fg transition-colors duration-200 hover:bg-accent-strong"
      >
        Take on this mission
        <ArrowUpRight className="size-4 transition-transform duration-200 group-hover/cta:translate-x-0.5 group-hover/cta:-translate-y-0.5" />
      </SectionLink>
    </div>
  )
}
