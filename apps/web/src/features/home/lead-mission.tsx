import { Button } from "@autoresearch/ui/components/button"
import { NumberTicker } from "@autoresearch/ui/motion/number-ticker"
import { ArrowUpRight } from "lucide-react"
import Link from "next/link"

import { OPEN_STATION } from "@/data/listed"
import { STACK } from "@/data/stack"
import type { MissionSummary } from "@/lib/mission-list"
import { station } from "@/lib/station"

const { name } = station(OPEN_STATION)
const color = STACK.find((line) => line.challenges.some(({ id }) => id === OPEN_STATION))?.color

/** The station that is open now, under the two maps: its dot and name, its score and the way in. */
export function LeadMission({ mission }: { mission: MissionSummary }) {
  return (
    <div
      data-ride="from"
      className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-line pt-4"
    >
      <div>
        <p className="text-sm text-fg-faint">Open now</p>
        <p className="mt-1 flex items-center gap-2.5 text-xl font-medium tracking-[-0.03em]">
          <i
            data-ride="dot"
            className="size-4 shrink-0 rounded-full border-4 bg-bg"
            style={{ borderColor: color }}
          />
          <span data-ride="name">{name}</span>
        </p>
        {mission.score === undefined ? null : (
          <p className="mt-1 text-sm text-fg-muted">
            An Ethereum block in{" "}
            <span className="text-fg tabular">
              <NumberTicker
                value={mission.score.value}
                fractionDigits={mission.score.decimals}
                suffix={mission.score.suffix}
              />
            </span>{" "}
            on one GPU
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
