import { Button } from "@autoresearch/ui/components/button"
import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

import type { MissionSummary } from "@/lib/mission-list"

/** The leading mission beside the hero image: its name, its score and the way in. */
export function LeadMission({ mission }: { mission: MissionSummary }) {
  return (
    <div className="border-t border-line pt-6">
      <Link href={mission.href} className="group/lead block">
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
      <Button asChild className="mt-6">
        <Link href={mission.href}>
          Enter mission
          <ArrowUpRight />
        </Link>
      </Button>
    </div>
  )
}
