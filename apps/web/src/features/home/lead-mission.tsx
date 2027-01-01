import { Button } from "@autoresearch/ui/components/button"
import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

import type { MissionSummary } from "@/lib/mission-list"

/** The mission that is open now, under the two maps: its name, its score and the way in. */
export function LeadMission({ mission }: { mission: MissionSummary }) {
  return (
    <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-line pt-4">
      <div>
        <p className="text-sm text-fg-faint">Open now</p>
        <p className="mt-1 text-xl tracking-tight">{mission.name}</p>
        {mission.score === undefined ? null : (
          <p className="mt-1 text-sm text-fg-muted">
            <span className="text-fg tabular">
              <NumberTicker
                value={mission.score.value}
                fractionDigits={mission.score.decimals}
                suffix={mission.score.suffix}
              />
            </span>{" "}
            per block, on one RTX PRO 6000
          </p>
        )}
      </div>
      <Button asChild>
        <Link href={mission.href}>
          Enter mission
          <ArrowUpRight />
        </Link>
      </Button>
    </div>
  )
}
