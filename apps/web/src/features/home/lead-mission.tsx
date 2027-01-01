import { Button } from "@autoresearch/ui/components/button"
import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { ArrowDown, ArrowUpRight } from "lucide-react"
import Link from "next/link"

import { SectionLink } from "@/features/site/section-link"
import type { MissionSummary } from "@/lib/mission-list"
import { routes } from "@/lib/routes"

/** The leading mission beside the hero image: its name, its score and the way in. */
export function LeadMission({ mission }: { mission: MissionSummary }) {
  return (
    <div className="border-t border-line pt-6">
      <Link href={mission.href} className="group/lead block">
        <p className="mb-1 text-sm text-fg-faint">Open now</p>
        <p className="text-xl tracking-tight transition-colors group-hover/lead:text-accent">
          {mission.name}
        </p>
        {mission.score === undefined ? null : (
          <p className="mt-3 text-6xl font-light tracking-[-0.04em] text-accent tabular">
            <NumberTicker
              value={mission.score.value}
              fractionDigits={mission.score.decimals}
              suffix={mission.score.suffix}
            />
          </p>
        )}
        <p className="mt-3 max-w-md text-sm text-fg-muted">
          {mission.score === undefined
            ? mission.label
            : "Average time per block, over 15 mainnet blocks on one RTX PRO 6000."}
        </p>
      </Link>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button asChild>
          <Link href={mission.href}>
            Enter mission
            <ArrowUpRight />
          </Link>
        </Button>
        <SectionLink
          href={routes.homeSection("stack")}
          className="group/next inline-flex items-center gap-1.5 text-sm hover:underline hover:underline-offset-4"
        >
          See what&apos;s next
          <ArrowDown className="size-3.5 transition-transform duration-300 group-hover/next:translate-y-0.5" />
        </SectionLink>
      </div>
    </div>
  )
}
