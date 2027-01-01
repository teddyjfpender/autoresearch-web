import { Badge } from "@autoresearch/ui/components/badge"
import { Container } from "@autoresearch/ui/components/layout"
import { cn } from "@autoresearch/ui/lib/cn"
import Link from "next/link"

import { OPEN_STATION, STACK, type StackChallenge } from "@/data/stack"
import type { MissionSummary } from "@/lib/mission-list"
import { routes } from "@/lib/routes"

/** One challenge as a stop on its line. Unopened ones lead to their brief on the Starknet map. */
function Stop({
  challenge,
  color,
  open,
  first,
  last,
}: {
  challenge: StackChallenge
  color: string
  open: MissionSummary | undefined
  first: boolean
  last: boolean
}) {
  const score = open?.score
  return (
    <li>
      <Link
        href={open?.href ?? routes.station(challenge.id)}
        className="group/stop relative grid min-h-17 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-4 py-3 transition-colors hover:bg-bg-raised lg:grid-cols-[1.5rem_minmax(0,1.1fr)_minmax(0,1.75fr)_minmax(0,0.9fr)_6.5rem] lg:gap-x-5"
      >
        <span
          aria-hidden
          hidden={first && last}
          className={cn(
            "absolute left-[0.5625rem] w-1.5",
            first ? "top-6 lg:top-1/2" : "top-0",
            last ? "h-6 lg:bottom-1/2 lg:h-auto" : "bottom-0",
          )}
          style={{ background: color }}
        />
        <span
          aria-hidden
          className="relative size-5.5 justify-self-center rounded-full border-4 transition-transform duration-300 group-hover/stop:scale-120"
          style={{ borderColor: color, background: open ? color : "var(--ar-bg)" }}
        />
        <span className="text-lg leading-tight tracking-tight sm:text-xl">
          {open?.name ?? challenge.name}
        </span>
        <span className="col-start-2 row-start-2 mt-1 text-sm text-fg-muted lg:col-start-3 lg:row-start-1 lg:mt-0">
          {challenge.role}
        </span>
        <span className="col-start-2 row-start-3 mt-1 font-mono text-xs text-fg-faint lg:col-start-4 lg:row-start-1 lg:mt-0">
          {score === undefined
            ? challenge.metric
            : `${score.value.toFixed(score.decimals)}${score.suffix} per block`}
        </span>
        <Badge
          tone={open ? "solid" : "neutral"}
          className="col-start-3 row-start-1 justify-self-end lg:col-start-5"
        >
          {open ? "Open now" : "Coming soon"}
        </Badge>
      </Link>
    </li>
  )
}

/** Every challenge in the stack, drawn as lines with stops: Hairy Cairo at the base. */
export function StackList({ lead }: { lead: MissionSummary | undefined }) {
  return (
    <section id="stack" aria-labelledby="stack-title" className="scroll-mt-24 pt-20 pb-28 sm:pt-28">
      <Container>
        <div className="grid gap-5 pb-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-10">
          <h2
            id="stack-title"
            className="text-[clamp(2rem,3.4vw,3rem)] leading-none font-normal tracking-[-0.04em]"
          >
            The stack
          </h2>
          <p className="max-w-xl text-fg-muted">
            Every layer between a Cairo contract and a verified block gets its own challenge. Read
            it from the ground up: Hairy Cairo at the base, a proven block at the top.
          </p>
        </div>
        {STACK.map((line) => (
          <div
            key={line.name}
            className="grid border-t border-line last:border-b lg:grid-cols-[12rem_minmax(0,1fr)]"
          >
            <h3 className="pt-5 pb-1 text-sm lg:pt-6">{line.name}</h3>
            <ul>
              {line.challenges.map((challenge, index) => (
                <Stop
                  key={challenge.id}
                  challenge={challenge}
                  color={line.color}
                  open={challenge.id === OPEN_STATION ? lead : undefined}
                  first={index === 0}
                  last={index === line.challenges.length - 1}
                />
              ))}
            </ul>
          </div>
        ))}
      </Container>
    </section>
  )
}
