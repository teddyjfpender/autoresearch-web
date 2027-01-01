"use client"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@autoresearch/ui/components/table"
import { Badge } from "@autoresearch/ui/components/badge"
import { Avatar } from "@autoresearch/ui/components/avatar"
import { cn } from "@autoresearch/ui/lib/cn"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { ArrowUpRight, ChevronRight, CircleDashed } from "lucide-react"
import { Fragment, useState } from "react"

import {
  BASKET_SIZE,
  formatBlock,
  isScored,
  isVerified,
  meanVerify,
  repeated,
  roundsOn,
  submissionName,
  submissionResults,
  type Author,
  type Round,
  type StwoEthereumChallenge,
  type SubmissionResult,
} from "@/data/stwo-ethereum/source"

import { Change } from "../live/runs"
import { AgentPromptDialog } from "../participate/agent-prompt-dialog"
import { contributePrompt } from "./contribute-prompt"
import { TrackTags } from "./track-tag"

/** Who submitted a round: GitHub avatar and handle, linked to their profile. */
function Authors({ authors }: { authors: readonly Author[] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      {authors.map((a) => (
        <a
          key={a.login}
          href={`https://github.com/${a.login}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg"
        >
          <Avatar name={a.login} src={a.avatarUrl} size="xs" />
          <span className="font-mono text-xs">@{a.login}</span>
        </a>
      ))}
    </span>
  )
}

const s = (value: number | null | undefined, digits = 2) =>
  value == null ? "—" : `${formatNumber(value, digits)} s`

function Source({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-fg-muted underline decoration-line-strong underline-offset-4 hover:text-fg"
    >
      {children}
      <ArrowUpRight aria-hidden className="size-3" />
    </a>
  )
}

/** The pages a visitor can open: the submission itself, and the public work its record names. */
function Links({ submission, runs }: SubmissionResult) {
  const named = new Map(runs.flatMap((run) => run.links).map((link) => [link.url, link.label]))
  return (
    <>
      {submission.url === null ? null : (
        <Source href={submission.url}>{submissionName(submission)}</Source>
      )}
      {[...named].map(([url, label]) => (
        <Source key={url} href={url}>
          {label}
        </Source>
      ))}
    </>
  )
}

/** Says when a submission's numbers are not verified results; the others need no tag. */
function Status({ submission, head }: SubmissionResult) {
  if (isVerified(submission))
    return head.diagnostic ? (
      <Badge size="sm" title="The record does not call this timing qualified">
        Diagnostic timing
      </Badge>
    ) : null
  return (
    <Badge size="sm" title="Not merged: these times are the submitter's own and are not ranked">
      <CircleDashed aria-hidden />
      {submission.state === "open" ? "In progress · unverified" : "Closed · unverified"}
    </Badge>
  )
}

/** On an open PR: instructions a visitor can hand to their agent to help with it. */
function Contribute({
  challenge,
  result,
}: {
  challenge: StwoEthereumChallenge
  result: SubmissionResult
}) {
  if (result.submission.state !== "open") return null
  const name = submissionName(result.submission)
  return (
    <div className="mt-3 text-left font-sans whitespace-normal">
      <AgentPromptDialog
        variant="outline"
        label="Contribute to this effort"
        eyebrow={`Contribute to ${name}`}
        description={`Copy these instructions to your agent to help with ${name}.`}
        challenge={{
          name,
          prompt: contributePrompt(challenge, result),
          note: `${name} is still open. Its results are not verified until it is merged.`,
        }}
      />
    </div>
  )
}

/** The paired change, and the run it is against. */
function Against({ round, rounds }: { round: Round; rounds: readonly Round[] }) {
  const { versus } = round
  if (versus === null) return <span className="text-fg-faint">First run</span>
  return (
    <>
      <Change percent={versus.percent} />
      <span className="mt-0.5 block text-xs text-fg-faint">
        {rounds.find((item) => item.id === versus.round)?.label} · faster on {String(versus.faster)}{" "}
        of {String(versus.blocks)}
      </span>
    </>
  )
}

/** The mean and its interval across the blocks. */
function Mean({ round }: { round: Round }) {
  return (
    <>
      {s(round.mean)}
      <span className="mt-0.5 hidden text-xs text-fg-faint sm:block">
        {formatNumber(round.interval.low, 2)}–{s(round.interval.high)}
      </span>
    </>
  )
}

interface Chosen {
  challenge: StwoEthereumChallenge
  hardware: string | undefined
  /** What the chart has chosen, and how to choose the run of a row there. */
  chosen: string | undefined
  onChoose: (round: string) => void
}

/** Links, buttons and the contribute dialog inside a row keep their own clicks. */
const ownClick = (target: EventTarget) =>
  target instanceof Element && target.closest("a,button,dialog") !== null

/** Verified submissions ranked fastest first, then unmerged ones, which have no rank. */
export function LeaderboardTable({ challenge, hardware, chosen, onChoose }: Chosen) {
  const rounds = roundsOn(challenge, hardware)
  const byMean = submissionResults(challenge, hardware).toSorted(
    (a, b) => a.head.mean - b.head.mean,
  )
  const rows = [
    ...byMean.filter((row) => isVerified(row.submission)),
    ...byMean.filter((row) => !isVerified(row.submission)),
  ]
  return (
    <div className="rounded-2xl border border-line">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">#</TableHead>
            <TableHead>Submission</TableHead>
            <TableHead className="hidden sm:table-cell">Submitted by</TableHead>
            <TableHead className="text-right">
              Mean<span className="hidden sm:inline"> ticket to root</span>
            </TableHead>
            <TableHead className="hidden text-right md:table-cell">
              Against the best before
            </TableHead>
            <TableHead className="hidden text-right lg:table-cell">CPU verify</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => {
            const verified = isVerified(row.submission)
            const leads = verified && i === 0
            return (
              <TableRow
                key={row.submission.id}
                className={cn(
                  "cursor-pointer align-top hover:bg-surface/60",
                  row.submission.id === chosen && "bg-surface/60",
                )}
                onClick={(event) => {
                  if (!ownClick(event.target)) onChoose(row.head.id)
                }}
              >
                <TableCell className="font-mono text-fg-faint tabular">
                  {verified ? String(i + 1) : "—"}
                </TableCell>
                <TableCell>
                  <p className="sm:whitespace-nowrap">
                    <button
                      type="button"
                      aria-pressed={row.submission.id === chosen}
                      className={cn("cursor-pointer text-left", leads && "text-accent")}
                      onClick={() => {
                        onChoose(row.head.id)
                      }}
                    >
                      {row.head.label}
                    </button>{" "}
                    {submissionName(row.submission) === "Reference" ? null : (
                      <span className="text-xs text-fg-faint">
                        {submissionName(row.submission)}
                      </span>
                    )}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    <Status {...row} />
                    <TrackTags labels={row.submission.labels} />
                    <Links {...row} />
                  </p>
                  <Contribute challenge={challenge} result={row} />
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <Authors authors={row.authors} />
                </TableCell>
                <TableCell
                  className={cn(
                    "text-right font-mono whitespace-nowrap tabular",
                    leads ? "text-accent" : verified ? "" : "text-fg-muted",
                  )}
                >
                  <Mean round={row.head} />
                  {row.runs.length > 1 ? (
                    <span className="mt-0.5 hidden text-xs text-fg-faint sm:block">
                      latest of {String(row.runs.length)} runs
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden text-right whitespace-nowrap tabular md:table-cell">
                  <Against round={row.head} rounds={rounds} />
                </TableCell>
                <TableCell className="hidden text-right font-mono whitespace-nowrap text-fg-muted tabular lg:table-cell">
                  {s(meanVerify(row.head), 1)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="border-t border-line px-4 py-3 text-xs text-fg-faint">
        One row per submission, using its latest run of all {String(BASKET_SIZE)} blocks. Under each
        mean is its {challenge.statistics.label}. Each change is paired block by block, with its own
        95% interval. Open PRs have no rank until they are merged. CPU verification is timed
        separately and is not in the score.
      </p>
    </div>
  )
}

/**
 * Every submission, latest first. Each row opens to the runs it reported, one row at a time, and
 * every run is paired with the best verified run before it on the same hardware.
 */
export function SubmissionsTable({ challenge, hardware, chosen, onChoose }: Chosen) {
  const rounds = roundsOn(challenge, hardware)
  const rows = submissionResults(challenge, hardware)
    .map((row, i) => ({ row, n: i + 1 }))
    .toReversed()
  const [open, setOpen] = useState<string | null>(null)
  const toggle = ({ submission, head }: SubmissionResult) => {
    setOpen(open === submission.id ? null : submission.id)
    onChoose(head.id)
  }
  return (
    <div className="rounded-2xl border border-line">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">#</TableHead>
            <TableHead>Submission</TableHead>
            <TableHead className="text-right">
              Mean<span className="hidden sm:inline"> ticket to root</span>
            </TableHead>
            <TableHead className="hidden text-right sm:table-cell">
              Against the best before
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ row, n }) => {
            const expanded = open === row.submission.id
            const panel = `runs-${row.submission.id}`
            return (
              <Fragment key={row.submission.id}>
                <TableRow
                  className={cn(
                    "cursor-pointer align-top hover:bg-surface/60",
                    row.runs.some((run) => run.id === chosen) && "bg-surface/60",
                  )}
                  onClick={(event) => {
                    if (!ownClick(event.target)) toggle(row)
                  }}
                >
                  <TableCell className="font-mono text-fg-faint tabular">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={panel}
                      aria-label={`${expanded ? "Hide" : "Show"} runs for ${row.head.label}`}
                      className="inline-flex items-center gap-1 rounded hover:text-fg"
                      onClick={() => {
                        toggle(row)
                      }}
                    >
                      <ChevronRight
                        aria-hidden
                        className={cn("size-3.5 transition-transform", expanded && "rotate-90")}
                      />
                      {String(n)}
                    </button>
                  </TableCell>
                  <TableCell className="max-w-xl">
                    <p>
                      {row.head.label}{" "}
                      <span className="hidden text-fg-muted sm:inline">
                        {submissionName(row.submission)}: {row.submission.title}
                      </span>
                      {row.runs.length === 1 ? null : (
                        <span className="ml-2 text-xs whitespace-nowrap text-fg-faint">
                          {String(row.runs.length)} runs
                        </span>
                      )}
                    </p>
                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                      <Status {...row} />
                      <TrackTags labels={row.submission.labels} />
                      <Authors authors={row.authors} />
                      <Links {...row} />
                      <span className="font-mono text-fg-faint">
                        {row.submission.createdAt.slice(0, 10)}
                      </span>
                    </p>
                    <Contribute challenge={challenge} result={row} />
                  </TableCell>
                  <TableCell className="text-right font-mono whitespace-nowrap tabular">
                    <Mean round={row.head} />
                  </TableCell>
                  <TableCell className="hidden text-right whitespace-nowrap tabular sm:table-cell">
                    <Against round={row.head} rounds={rounds} />
                  </TableCell>
                </TableRow>
                {!expanded
                  ? null
                  : row.runs.map((run, j) => (
                      <TableRow
                        key={run.id}
                        id={j === 0 ? panel : undefined}
                        className={cn(
                          "cursor-pointer border-line/60 align-top",
                          run.id === chosen ? "bg-surface" : "bg-surface/40",
                        )}
                        onClick={() => {
                          onChoose(run.id)
                        }}
                      >
                        <TableCell />
                        <TableCell className="py-2.5 pl-8">
                          <p className="text-sm">
                            <span className="font-mono text-xs text-fg-faint">
                              run {String(j + 1)}
                            </span>{" "}
                            <button
                              type="button"
                              aria-pressed={run.id === chosen}
                              className="cursor-pointer"
                            >
                              {run.label}
                            </button>
                          </p>
                          <p className="mt-0.5 max-w-prose text-xs leading-relaxed text-fg-muted">
                            {run.change}
                            {run.wall === null
                              ? null
                              : ` All ${String(BASKET_SIZE)} blocks took ${formatNumber(run.wall, 1)} s from the first ticket to the last root.`}
                          </p>
                        </TableCell>
                        <TableCell className="py-2.5 text-right font-mono text-sm whitespace-nowrap text-fg-muted tabular">
                          <Mean round={run} />
                        </TableCell>
                        <TableCell className="hidden py-2.5 text-right text-sm whitespace-nowrap tabular sm:table-cell">
                          <Against round={run} rounds={rounds} />
                        </TableCell>
                      </TableRow>
                    ))}
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
      <p className="border-t border-line px-4 py-3 text-xs text-fg-faint">
        Latest first; open a row for its runs. Each change is paired over the same 15 blocks with
        the best verified run before it, and has its 95% interval. It is bold where that interval
        leaves out zero. Under each mean is its {challenge.statistics.label}.
      </p>
    </div>
  )
}

/** Every block in every complete basket: the raw data behind the charts. */
export function BlockMatrix({
  challenge,
  hardware,
}: {
  challenge: StwoEthereumChallenge
  hardware: string | undefined
}) {
  const rounds = roundsOn(challenge, hardware).filter(isScored)
  const blocks = challenge.blocks.toSorted((a, b) => a.guestSteps - b.guestSteps)
  const again = rounds.reduce((sum, round) => sum + repeated(round).length, 0)
  return (
    <div className="rounded-2xl border border-line">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Block</TableHead>
            <TableHead className="text-right">Mgas</TableHead>
            <TableHead className="text-right">Txs</TableHead>
            <TableHead className="text-right">M steps</TableHead>
            {rounds.map((r) => (
              <TableHead key={r.id} className="text-right" title={r.label}>
                <span className="block normal-case">{r.label}</span>
                <span className="block text-[0.625rem] opacity-70">{r.date}</span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {blocks.map((block) => (
            <TableRow key={block.block}>
              <TableCell className="font-mono tabular">{formatBlock(block.block)}</TableCell>
              <TableCell className="text-right font-mono text-fg-muted tabular">
                {formatNumber(block.gasUsed / 1e6, 1)}
              </TableCell>
              <TableCell className="text-right font-mono text-fg-muted tabular">
                {String(block.transactions)}
              </TableCell>
              <TableCell className="text-right font-mono text-fg-muted tabular">
                {formatNumber(block.guestSteps / 1e6, 0)}
              </TableCell>
              {rounds.map((r) => {
                const [first, ...more] = r.blocks.find((b) => b.block === block.block)?.trials ?? []
                return (
                  <TableCell key={r.id} className="text-right font-mono whitespace-nowrap tabular">
                    {first === undefined ? "—" : formatNumber(first, 2)}
                    {more.map((value) => (
                      <span key={value} className="block text-xs text-fg-faint">
                        again {formatNumber(value, 2)}
                      </span>
                    ))}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
          <TableRow className="align-top">
            <TableCell colSpan={4}>
              Mean
              <span className="mt-0.5 block text-xs text-fg-faint">
                {challenge.statistics.label}
              </span>
            </TableCell>
            {rounds.map((r) => (
              <TableCell key={r.id} className="text-right font-mono whitespace-nowrap tabular">
                <Mean round={r} />
              </TableCell>
            ))}
          </TableRow>
        </TableBody>
      </Table>
      <p className="border-t border-line px-4 py-3 text-xs text-fg-faint">
        Seconds from ticket to root, per block, fewest guest steps first.{" "}
        {again === 0
          ? "Every time is one run, so there is no run-to-run noise to show."
          : "Every time is one run. The blocks marked again were timed twice on the same build, and the first time is the one in the mean."}
      </p>
    </div>
  )
}

/** Runs that did not complete the basket. They have no mean, and say why. */
export function PartialRuns({ challenge }: { challenge: StwoEthereumChallenge }) {
  if (challenge.partial.length === 0) return null
  return (
    <section className="rounded-2xl border border-line px-4 py-4">
      <h3 className="text-sm">Incomplete runs, not scored</h3>
      <ul className="mt-3 space-y-3 text-sm">
        {challenge.partial.map(({ id, label, hardware, change, blocks }) => {
          const { count, gpu } = challenge.classes.find((item) => item.id === hardware) ?? {}
          return (
            <li key={id} className="border-t border-line pt-3">
              {label}{" "}
              <span className="text-fg-faint">
                {count === undefined ? "" : `${String(count)}× ${gpu ?? ""} · `}
                {String(blocks.filter(({ status }) => status === "accepted").length)} of{" "}
                {String(blocks.length)} roots checked
              </span>
              <p className="mt-1 max-w-prose text-fg-muted">{change}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
