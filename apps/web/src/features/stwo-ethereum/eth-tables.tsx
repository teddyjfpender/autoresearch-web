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
  score,
  STAGES,
  stageMeans,
  submissionName,
  submissionResults,
  type Author,
  type StwoEthereumChallenge,
  type Submission,
  type SubmissionResult,
} from "@/data/stwo-ethereum/source"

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

/** Publication is a quarter-second residual: the chart shows it, the table leaves it out. */
const TABLE_STAGES = STAGES.filter((stage) => stage.key !== "publication")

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

/** How a submission links back to GitHub: the PR, or the reference commit. */
function SubmissionLink({ submission }: { submission: Submission }) {
  return (
    <Source href={submission.url}>
      {submission.kind === "pr"
        ? submissionName(submission)
        : `commit ${submission.id.replace("commit-", "")}`}
    </Source>
  )
}

/** Says when a submission's numbers are not verified; merged work needs no tag. */
function Status({ submission }: { submission: Submission }) {
  if (isVerified(submission)) return null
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

function Speed({ ratio }: { ratio: number }) {
  return (
    <span className={ratio >= 1 ? "text-good" : "text-heat"}>
      {formatNumber(ratio, 2)}× {ratio >= 1 ? "faster" : "slower"}
    </span>
  )
}

/** Verified submissions ranked fastest first, then unmerged ones, which have no rank. */
export function LeaderboardTable({ challenge }: { challenge: StwoEthereumChallenge }) {
  const byMean = submissionResults(challenge).toSorted((a, b) => a.head.mean - b.head.mean)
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
            <TableHead className="text-right">Mean ticket to root</TableHead>
            {TABLE_STAGES.map((stage) => (
              <TableHead key={stage.key} className="hidden text-right xl:table-cell">
                {stage.label}
              </TableHead>
            ))}
            <TableHead className="hidden text-right md:table-cell">CPU verify</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => {
            const stages = stageMeans(row.head)
            const verified = isVerified(row.submission)
            const leads = verified && i === 0
            return (
              <TableRow key={row.submission.id} className="align-top">
                <TableCell className="font-mono text-fg-faint tabular">
                  {verified ? String(i + 1) : "—"}
                </TableCell>
                <TableCell>
                  <p className={cn("whitespace-nowrap", leads ? "text-accent" : undefined)}>
                    {submissionName(row.submission)}{" "}
                    <span className="text-xs text-fg-faint">· {row.head.label}</span>
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    <Status submission={row.submission} />
                    <TrackTags labels={row.submission.labels} />
                    <SubmissionLink submission={row.submission} />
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
                  {s(row.head.mean)}
                  {row.runs.length > 1 ? (
                    <span className="mt-0.5 block text-xs text-fg-faint">
                      latest of {String(row.runs.length)} runs
                    </span>
                  ) : null}
                </TableCell>
                {TABLE_STAGES.map((stage) => (
                  <TableCell
                    key={stage.key}
                    className="hidden text-right font-mono whitespace-nowrap text-fg-muted tabular xl:table-cell"
                  >
                    {stages === null ? (
                      <span className="text-fg-faint" title="This run published no stage split">
                        —
                      </span>
                    ) : (
                      s(stages[stage.key])
                    )}
                  </TableCell>
                ))}
                <TableCell className="hidden text-right font-mono whitespace-nowrap text-fg-muted tabular md:table-cell">
                  {s(meanVerify(row.head), 1)}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="border-t border-line px-4 py-3 text-xs text-fg-faint">
        One row per submission, using its latest run of all {String(BASKET_SIZE)} blocks. Open PRs
        are unverified and have no rank: their times are the submitter&apos;s own until the PR is
        merged. CPU verification is timed separately and is not in the score. Track tags come from
        the challenge repository.
      </p>
    </div>
  )
}

/**
 * Every submission, latest first, with its change against the one made before it. Each row opens to
 * the runs it reported, each against the run before it in the same PR.
 */
export function SubmissionsTable({ challenge }: { challenge: StwoEthereumChallenge }) {
  const chronological = submissionResults(challenge)
  const rows = chronological.map((row, i) => ({ row, n: i + 1, previous: chronological[i - 1] }))
  rows.reverse()
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (id: string) => {
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  return (
    <div className="rounded-2xl border border-line">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-12">#</TableHead>
            <TableHead>Submission</TableHead>
            <TableHead className="text-right">Mean ticket to root</TableHead>
            <TableHead className="text-right">Vs the one before</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ row, n, previous }) => {
            const expanded = open.has(row.submission.id)
            const panel = `runs-${row.submission.id}`
            return (
              <Fragment key={row.submission.id}>
                <TableRow
                  className="cursor-pointer align-top hover:bg-surface/60"
                  onClick={(event) => {
                    // Links, buttons and the contribute dialog inside the row keep their own clicks.
                    if (event.target instanceof Element && event.target.closest("a,button,dialog"))
                      return
                    toggle(row.submission.id)
                  }}
                >
                  <TableCell className="font-mono text-fg-faint tabular">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={panel}
                      aria-label={`${expanded ? "Hide" : "Show"} runs for ${submissionName(row.submission)}`}
                      className="inline-flex items-center gap-1 rounded hover:text-fg"
                      onClick={() => {
                        toggle(row.submission.id)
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
                      {submissionName(row.submission)}{" "}
                      <span className="text-fg-muted">{row.submission.title}</span>
                      <span className="ml-2 text-xs text-fg-faint">
                        {String(row.runs.length)} {row.runs.length === 1 ? "run" : "runs"}
                      </span>
                    </p>
                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                      <Status submission={row.submission} />
                      <TrackTags labels={row.submission.labels} />
                      <Authors authors={row.authors} />
                      <SubmissionLink submission={row.submission} />
                      <span className="font-mono text-fg-faint">
                        {row.submission.createdAt.slice(0, 10)}
                      </span>
                    </p>
                    <Contribute challenge={challenge} result={row} />
                  </TableCell>
                  <TableCell className="text-right font-mono whitespace-nowrap tabular">
                    {s(row.head.mean)}
                  </TableCell>
                  <TableCell className="text-right font-mono whitespace-nowrap tabular">
                    {previous === undefined ? (
                      <span className="text-fg-faint">first</span>
                    ) : (
                      <>
                        <Speed ratio={previous.head.mean / row.head.mean} />
                        <span className="mt-0.5 block text-xs text-fg-faint">
                          vs {submissionName(previous.submission)}, {s(previous.head.mean)}
                        </span>
                      </>
                    )}
                  </TableCell>
                </TableRow>
                {!expanded
                  ? null
                  : row.runs.map((run, j) => {
                      const before = j === 0 ? undefined : row.runs[j - 1]
                      const mean = score(run)
                      const beforeMean = before === undefined ? null : score(before)
                      return (
                        <TableRow
                          key={run.id}
                          id={j === 0 ? panel : undefined}
                          className="border-line/60 bg-surface/40 align-top"
                        >
                          <TableCell />
                          <TableCell className="py-2.5 pl-8">
                            <p className="text-sm">
                              <span className="font-mono text-xs text-fg-faint">
                                run {String(j + 1)}
                              </span>{" "}
                              {run.label}{" "}
                              <span className="font-mono text-xs text-fg-faint">
                                {run.commit ?? ""}
                              </span>
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-fg-muted">
                              {run.change}
                            </p>
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-sm whitespace-nowrap text-fg-muted tabular">
                            {s(mean)}
                          </TableCell>
                          <TableCell className="py-2.5 text-right font-mono text-xs whitespace-nowrap tabular">
                            {mean === null || beforeMean === null ? (
                              <span className="text-fg-faint">first run</span>
                            ) : (
                              <Speed ratio={beforeMean / mean} />
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
      <p className="border-t border-line px-4 py-3 text-xs text-fg-faint">
        Latest first; open a row for its runs. Speed-up is the earlier mean over this one, on the
        same 15 blocks and the same card: above 1× is faster. A PR is compared with the submission
        made before it by its latest run; its runs are compared with each other.
      </p>
    </div>
  )
}

/** Every block in every complete basket: the raw data behind the charts. */
export function BlockMatrix({ challenge }: { challenge: StwoEthereumChallenge }) {
  const rounds = challenge.rounds.filter(isScored)
  const blocks = challenge.blocks.toSorted((a, b) => a.guestSteps - b.guestSteps)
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
                const run = r.blocks.find((b) => b.block === block.block)
                return (
                  <TableCell key={r.id} className="text-right font-mono whitespace-nowrap tabular">
                    {run?.total == null ? "—" : formatNumber(run.total, 2)}
                  </TableCell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="border-t border-line px-4 py-3 text-xs text-fg-faint">
        Seconds from ticket to root, per block, fewest guest steps first.
      </p>
    </div>
  )
}
