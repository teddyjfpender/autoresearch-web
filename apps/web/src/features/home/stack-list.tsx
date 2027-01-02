import { Avatar } from "@autoresearch/ui/components/avatar"
import { Badge } from "@autoresearch/ui/components/badge"
import { Button } from "@autoresearch/ui/components/button"
import { Container } from "@autoresearch/ui/components/layout"
import { cn } from "@autoresearch/ui/lib/cn"
import { ArrowUpRight, Plus } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"

import { OPEN_STATION } from "@/data/listed"
import { STACK, type StackChallenge } from "@/data/stack"
import {
  submissionName,
  submissionResults,
  type StwoEthereumChallenge,
} from "@/data/stwo-ethereum/source"
import { Fold } from "@/features/fold/fold"
import { Folds } from "@/features/fold/folds"
import { AgentPromptDialog } from "@/features/participate/agent-prompt-dialog"
import { contributePrompt } from "@/features/stwo-ethereum/contribute-prompt"
import type { Crew, CrewMember } from "@/lib/crew"
import type { MissionSummary } from "@/lib/mission-list"
import { mapHref } from "@/lib/domain-url"
import { routes } from "@/lib/routes"
import { station, stationBrief, waysIn } from "@/lib/station"

import { CopyButton } from "./copy-button"

/** Names the people on a stop. Undefined means we could not find out, so it says nothing. */
function People({ members, empty }: { members: readonly CrewMember[] | undefined; empty: string }) {
  if (members === undefined) return null
  if (members.length === 0) return <p className="text-sm text-fg-muted">{empty}</p>
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      {members.map((member) => (
        <a
          key={member.login}
          href={member.url}
          className="inline-flex items-center gap-2 hover:underline hover:underline-offset-4"
        >
          <Avatar name={member.login} src={member.avatarUrl} size="xs" />@{member.login}
        </a>
      ))}
    </p>
  )
}

/** Ways to start on a challenge that has not opened, from a full baseline to one question. */
function Soon({ challenge }: { challenge: StackChallenge }) {
  const [first, ...rest] = waysIn(challenge.id)
  return (
    <>
      {first === undefined ? null : (
        <Button asChild>
          <a href={first.href}>
            {first.label}
            <ArrowUpRight />
          </a>
        </Button>
      )}
      <CopyButton variant="outline" text={stationBrief(challenge.id)}>
        Copy brief for your agent
      </CopyButton>
      <span className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {rest.map((way) => (
          <a
            key={way.id}
            href={way.href}
            className="py-1.5 underline decoration-line-strong underline-offset-4 hover:decoration-fg"
          >
            {way.label}
          </a>
        ))}
        <Link
          href={routes.station(challenge.id)}
          className="py-1.5 underline decoration-line-strong underline-offset-4 hover:decoration-fg"
        >
          Find it on the map
        </Link>
      </span>
    </>
  )
}

/** Ways into the open mission: race it, or help someone whose run is not verified yet. */
function Running({
  lead,
  challenge,
}: {
  lead: MissionSummary
  challenge: StwoEthereumChallenge | null
}) {
  const open =
    challenge === null
      ? []
      : submissionResults(challenge).filter((result) => result.submission.state === "open")
  return (
    <>
      <Button asChild>
        <Link href={lead.href}>
          Enter mission
          <ArrowUpRight />
        </Link>
      </Button>
      {challenge === null
        ? null
        : open.map((result) => {
            const name = submissionName(result.submission)
            return (
              <AgentPromptDialog
                key={result.submission.id}
                variant="outline"
                size="md"
                label={`Help @${result.authors[0]?.login ?? "someone"} finish ${name}`}
                eyebrow={`Contribute to ${name}`}
                description={`Copy these instructions to your agent to help with ${name}.`}
                challenge={{
                  name,
                  prompt: contributePrompt(challenge, result),
                  note: `${name} is still open. Its results are not verified until it is merged.`,
                }}
              />
            )
          })}
    </>
  )
}

/** One challenge as a stop on its line. It opens in place to show the work and the ways in. */
function Stop({
  challenge,
  color,
  open,
  members,
  first,
  last,
  children,
}: {
  challenge: StackChallenge
  color: string
  open: MissionSummary | undefined
  members: readonly CrewMember[] | undefined
  first: boolean
  last: boolean
  children: ReactNode
}) {
  const score = open?.score
  const { input, output, task, implementations } = station(challenge.id)
  return (
    <li data-ride="from">
      <Fold
        name="stack"
        className="group/stop"
        open={open !== undefined}
        summaryClassName="relative grid min-h-17 cursor-pointer list-none grid-cols-[1.5rem_minmax(0,1fr)_auto_1rem] items-center gap-x-4 py-3 lg:grid-cols-[1.5rem_minmax(0,1.25fr)_minmax(0,1.6fr)_minmax(0,0.9fr)_6.5rem_1rem] lg:gap-x-5 [&::-webkit-details-marker]:hidden"
        summary={
          <>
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
              data-ride="dot"
              className="relative size-5.5 justify-self-center rounded-full border-4 bg-bg transition-[scale,background-color] duration-200 group-open/stop:bg-current group-hover/stop:scale-120"
              style={{ borderColor: color, color }}
            />
            <span className="flex items-center gap-3 text-lg leading-tight tracking-tight sm:text-xl">
              <span data-ride="name">{challenge.name}</span>
              {members === undefined || members.length === 0 ? null : (
                <span className="inline-flex -space-x-1.5">
                  {members.slice(0, 3).map((member) => (
                    <Avatar
                      key={member.login}
                      name={member.login}
                      src={member.avatarUrl}
                      size="xs"
                      title={`@${member.login}`}
                    />
                  ))}
                </span>
              )}
            </span>
            <span className="col-start-2 col-end-4 row-start-2 mt-1 text-sm text-fg-muted lg:col-start-3 lg:col-end-4 lg:row-start-1 lg:mt-0">
              {challenge.role}
            </span>
            <span className="col-start-2 col-end-4 row-start-3 mt-1 font-mono text-xs text-fg-faint lg:col-start-4 lg:col-end-5 lg:row-start-1 lg:mt-0">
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
            <Plus
              aria-hidden
              className="fold-mark col-start-4 row-start-1 size-4 text-fg-faint group-open/stop:rotate-45 group-hover/stop:text-fg lg:col-start-6"
            />
          </>
        }
      >
        <div className="relative pb-9 pl-10 lg:pl-11">
          <span
            aria-hidden
            hidden={last}
            className="absolute inset-y-0 left-[0.5625rem] w-1.5"
            style={{ background: color }}
          />
          <dl className="grid gap-x-10 gap-y-4 pt-2 text-sm sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
            <div>
              <dt className="text-fg-faint">Takes</dt>
              <dd className="mt-1">{input}</dd>
            </div>
            <div>
              <dt className="text-fg-faint">Gives</dt>
              <dd className="mt-1">{output}</dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-1">
              <dt className="text-fg-faint">{open ? "What counts" : "First experiment"}</dt>
              <dd className="mt-1 max-w-prose">{task}</dd>
            </div>
          </dl>
          {implementations.length === 0 ? null : (
            <p className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <span className="text-fg-faint">Implementations</span>
              {implementations.map((item) => (
                <a
                  key={item.name}
                  href={item.href}
                  className="underline decoration-line-strong underline-offset-4 hover:decoration-fg"
                >
                  {item.name}
                </a>
              ))}
              <span className="text-fg-faint">and yours, next</span>
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">{children}</div>
          <div className="mt-5">
            <People
              members={members}
              empty="No one is on the map here yet. The first baseline is open."
            />
          </div>
        </div>
      </Fold>
    </li>
  )
}

/** Every challenge in the stack, drawn as lines with stops: Hairy Cairo at the base. */
export function StackList({
  lead,
  challenge,
  crew,
}: {
  lead: MissionSummary | undefined
  challenge: StwoEthereumChallenge | null
  crew: Crew | null
}) {
  const racers: CrewMember[] =
    challenge === null
      ? []
      : [
          ...new Map(
            submissionResults(challenge).flatMap(({ submission, authors }) =>
              authors.map((author) => [
                author.login,
                { ...author, url: submission.url ?? `https://github.com/${author.login}` },
              ]),
            ),
          ).values(),
        ]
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
          <p className="max-w-xl text-pretty text-fg-muted">
            Each layer hands its work to the next, from Hairy Cairo at the base to a proven block at
            the top. Open a stop to see what it needs. You can start before its challenge does: set
            a baseline, break the check or ask a question.{" "}
            <Link
              href={mapHref("starknet")}
              className="whitespace-nowrap text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg"
            >
              See it as a map
            </Link>
          </p>
        </div>
        <Folds>
          {STACK.map((line) => (
            <div
              key={line.name}
              className="grid border-t border-line last:border-b lg:grid-cols-[12rem_minmax(0,1fr)]"
            >
              <h3 className="pt-5 pb-1 text-sm lg:pt-6">{line.name}</h3>
              <ul>
                {line.challenges.map((item, index) => {
                  const open = item.id === OPEN_STATION ? lead : undefined
                  return (
                    <Stop
                      key={item.id}
                      challenge={item}
                      color={line.color}
                      open={open}
                      members={open ? racers : crew === null ? undefined : (crew[item.id] ?? [])}
                      first={index === 0}
                      last={index === line.challenges.length - 1}
                    >
                      {open ? (
                        <Running lead={open} challenge={challenge} />
                      ) : (
                        <Soon challenge={item} />
                      )}
                    </Stop>
                  )
                })}
              </ul>
            </div>
          ))}
        </Folds>
      </Container>
    </section>
  )
}
