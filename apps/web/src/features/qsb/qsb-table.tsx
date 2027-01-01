"use client"

import { cn } from "@autoresearch/ui/lib/cn"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { ChevronDown } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"

import { Fragment } from "react"
import type * as React from "react"

import { designLabel, hashLabel, referenceName, stages, type QsbDesign } from "@/data/qsb/source"
import { Fold } from "@/features/fold/fold"
import { formatDate } from "@/lib/dates"

const COLUMNS =
  "grid-cols-[2.25rem_minmax(0,1fr)_6rem_1.5rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_6rem_5.5rem_6.5rem_1.5rem]"

const yesNo = (value: boolean) => (value ? "yes" : "no")

/** One labelled fact: a value and, under it, what it means. */
function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        {note === undefined ? null : <p className="text-xs text-fg-faint">{note}</p>}
      </div>
      <p className="shrink-0 font-mono text-sm text-fg-muted tabular">{value}</p>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0">
      <h4 className="text-label">{title}</h4>
      <div className="mt-2 divide-y divide-line border-y border-line">{children}</div>
    </section>
  )
}

/**
 * A design opened up, in three plain sections (how it is built, how secure it is, what it
 * costs), with the judge's evidence and the raw design.json tucked underneath.
 */
function Evidence({ design }: { design: QsbDesign }) {
  const spec = design.design
  const split = design.diagnostics?.cost_split
  const fee = split?.fee_sats ?? null
  const gpu = split?.gpu_sats ?? null
  return (
    <div className="space-y-6 border-t border-line px-4 py-5 sm:px-6">
      {design.current ? null : (
        <p className="text-sm text-fg-muted">
          Judged under {design.judge}. The current judge hasn&apos;t re-run this design, so it
          isn&apos;t ranked, and its price follows {design.judge}&apos;s rules.
        </p>
      )}
      {design.kind === "baseline" ? (
        <p className="text-sm text-fg-muted">
          {referenceName(design.id)}: one of the tiers in the research write-up&apos;s security
          menu, designed by hand before the optimizer and judged like any submission.
        </p>
      ) : null}
      <div className="grid gap-8 lg:grid-cols-3">
        <Section title="How it is built">
          <Fact
            label="Stages"
            value={String(stages(spec))}
            note="a pinning puzzle plus one stage per round"
          />
          <Fact label="Puzzle hash" value={hashLabel(spec.hash)} />
          <Fact label="Pushes per round" value={String(spec.n)} note="dummies and commitments, n" />
          <Fact label="Signature pool" value={String(spec.k)} note="nonce signatures, k" />
          <Fact label="Pinning chain" value={String(spec.chain_pin)} />
          <Fact
            label="Signs pool index / level"
            value={`${yesNo(spec.sign_j)} / ${yesNo(spec.sign_lvl)}`}
          />
          <Fact label="Compressed keys only" value={yesNo(spec.force_comp)} />
          {spec.rounds.map((r, i) => (
            <Fact
              key={`round-${String(i)}`}
              label={`Round ${String(i + 1)}`}
              value={`t ${String(r.t)}${r.b > 0 ? ` +${String(r.b)}` : ""} · k ${String(r.k)} · chain ${String(r.chain)}`}
            />
          ))}
        </Section>
        <Section title="How secure it is">
          <Fact
            label="Classical"
            value={`${formatNumber(design.score.preimage_bits, 2)} bits`}
            note="work to redirect the spend (2nd preimage): the score"
          />
          <Fact
            label="Quantum"
            value={`${formatNumber(design.score.quantum_bits, 2)} bits`}
            note="sequential quantum queries for the same attack"
          />
          <Fact
            label="Collision"
            value={`${formatNumber(design.score.collision_bits, 2)} bits`}
            note="work for the spender to sign two transactions at once"
          />
          <Fact
            label="Bits are"
            value={design.score.bits_confidence}
            note={
              design.score.bits_confidence === "proven"
                ? "covered by a Lean theorem"
                : "computed and attacker-audited by the judge"
            }
          />
        </Section>
        <Section title="What it costs">
          <Fact
            label="Total"
            value={`${formatNumber(design.score.sats, 0)} sats`}
            note={`fee at ${String(5)} sat/vB plus GPU time at the judge's price`}
          />
          {fee === null || gpu === null ? null : (
            <div className="py-2.5">
              <div className="flex h-2 overflow-hidden rounded-full bg-surface">
                <span
                  className="bg-fg-muted"
                  style={{ width: `${String((fee / (fee + gpu)) * 100)}%` }}
                />
                <span
                  className="bg-accent"
                  style={{ width: `${String((gpu / (fee + gpu)) * 100)}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-fg-faint">
                <span>fee {formatNumber(fee, 0)}</span>
                <span>GPU {formatNumber(gpu, 0)}</span>
              </div>
            </div>
          )}
          <Fact
            label="GPU time"
            value={`${formatNumber(design.cost.gpu_hours_rtx4090, 2)} h`}
            note="RTX 4090, to find an honest spend"
          />
          <Fact
            label="Transaction size"
            value={`${formatNumber(design.cost.total_vbytes, 0)} vB`}
            note={`script ${formatNumber(design.cost.script_bytes, 0)} B + unlock ${formatNumber(design.cost.scriptsig_bytes, 0)} B`}
          />
        </Section>
      </div>
      <Fold
        className="group text-xs text-fg-faint"
        summaryClassName="cursor-pointer list-none text-fg-muted hover:text-fg"
        summary={
          <>
            Judge evidence: {design.mode ?? "—"} run on {formatDate(design.at)} ·{" "}
            {formatNumber(design.audit.runs ?? 0, 0)} attacker runs ·{" "}
            {formatNumber(design.consensus.vectors ?? 0, 0)} Bitcoin Core + Lean vectors
            <span className="ml-1 group-open:invisible">· show raw</span>
          </>
        }
      >
        <div className="mt-3 space-y-2">
          <code className="block font-mono break-all">{JSON.stringify(spec)}</code>
          <p className="font-mono">challenge/leaderboard/runs/{design.file}</p>
        </div>
      </Fold>
    </div>
  )
}

/**
 * The board as rows: one per distinct design, least GPU time first among those at or above the tier's
 * bit floor. A row opens its exact configuration and the judge's evidence.
 */
export function QsbTable({
  designs,
  threshold,
  showAll,
  onShowAll,
  selected,
  onSelect,
}: {
  designs: readonly QsbDesign[]
  threshold: number
  showAll: boolean
  onShowAll: (next: boolean) => void
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const byTime = (list: readonly QsbDesign[]) =>
    list.toSorted((a, b) =>
      a.cost.gpu_hours_rtx4090 === b.cost.gpu_hours_rtx4090
        ? a.score.sats - b.score.sats
        : a.cost.gpu_hours_rtx4090 - b.cost.gpu_hours_rtx4090,
    )
  const reaches = (d: QsbDesign) => showAll || d.score.preimage_bits >= threshold
  // Ranked rows (current judge) first; history from an archived judge after, unranked.
  const ranked = byTime(designs.filter((d) => d.current && reaches(d)))
  const history = byTime(designs.filter((d) => !d.current && reaches(d)))
  const rows = [...ranked, ...history]
  const fastest = rows.reduce((m, r) => Math.min(m, r.cost.gpu_hours_rtx4090), Infinity)
  const hidden = designs.length - rows.length
  const historyJudge = history[0]?.judge
  return (
    <div className="overflow-hidden rounded-2xl border border-line">
      <div
        className={cn("hidden gap-4 border-b border-line px-4 py-3 sm:grid sm:px-6", COLUMNS)}
        aria-hidden
      >
        <span className="text-label">#</span>
        <span className="text-label">Design</span>
        <span className="text-right text-label">Security</span>
        <span className="text-right text-label">GPU time</span>
        <span className="text-right text-label">Total cost</span>
        <span />
      </div>
      <ul>
        {rows.map((row, i) => {
          const open = selected === row.id
          const base = row.kind === "baseline"
          const old = !row.current
          // Baselines are reference points and history isn't ranked: only current submissions are numbered.
          const rank = rows.slice(0, i + 1).filter((r) => r.current && r.kind !== "baseline").length
          return (
            <Fragment key={row.id}>
              {old && i === ranked.length ? (
                <li className="border-b border-line bg-surface/40 px-4 py-3 text-xs text-fg-muted sm:px-6">
                  Judged under {historyJudge ?? "an earlier judge"}, not yet re-run under the
                  current judge. Shown for reference; not ranked, and their prices follow the
                  earlier judge&apos;s rules.
                </li>
              ) : null}
              <li className={cn("border-b border-line last:border-0", old && "text-fg-muted")}>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => {
                    onSelect(open ? null : row.id)
                  }}
                  className={cn(
                    "grid w-full cursor-pointer items-center gap-4 px-4 py-4 text-left transition-colors duration-200 hover:bg-surface/60 sm:px-6",
                    COLUMNS,
                    open && "bg-surface/40",
                  )}
                >
                  <span
                    className={cn(
                      "font-mono text-xs tabular",
                      row.frontier ? "text-fg-muted" : "text-fg-faint",
                    )}
                  >
                    {base || old ? "—" : String(rank).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">
                    <span className="line-clamp-2 block sm:truncate">
                      {designLabel(row.design)}
                    </span>
                    <span className="block truncate text-xs text-fg-faint">
                      {old
                        ? `${base ? referenceName(row.id) : row.id} · ${row.judge}`
                        : base
                          ? referenceName(row.id)
                          : `${row.id}${row.frontier ? "" : ` · beaten by ${row.dominatedBy ?? "—"}`}`}
                    </span>
                    <span aria-hidden className="mt-2 block h-1 rounded-full bg-surface">
                      <span
                        className={cn(
                          "block h-full rounded-full",
                          old
                            ? "bg-line-strong"
                            : base
                              ? "bg-heat"
                              : row.frontier
                                ? "bg-accent"
                                : "bg-fg-faint",
                        )}
                        style={{
                          width: `${String((fastest / row.cost.gpu_hours_rtx4090) * 100)}%`,
                        }}
                      />
                    </span>
                  </span>
                  <span className="hidden text-right font-mono text-sm tabular sm:block">
                    {formatNumber(row.score.preimage_bits, 1)} bits
                  </span>
                  <span
                    className={cn(
                      "hidden text-right font-mono text-sm tabular sm:block",
                      i === 0 && !old ? "text-accent" : "text-fg-muted",
                    )}
                  >
                    {formatNumber(row.cost.gpu_hours_rtx4090, 2)} h
                  </span>
                  <span
                    className={cn(
                      "text-right font-mono text-sm tabular",
                      old ? "text-fg-muted" : "text-fg",
                    )}
                  >
                    {formatNumber(row.score.sats, 0)} sats
                    <span className="block text-xs text-fg-muted sm:hidden">
                      {formatNumber(row.score.preimage_bits, 2)} bits
                    </span>
                  </span>
                  <ChevronDown
                    aria-hidden
                    className={cn(
                      "size-4 justify-self-end text-fg-faint transition-transform duration-500 ease-out-expo",
                      open && "rotate-180 text-fg",
                    )}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {open ? (
                    <motion.div
                      key="evidence"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <Evidence design={row} />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            </Fragment>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs text-fg-faint sm:px-6">
        <span>
          {showAll
            ? `All ${String(designs.length)} designs, least GPU time first`
            : `Designs with at least ${String(threshold)} bits, least GPU time first`}
          {history.length > 0
            ? ` · ${String(history.length)} from ${historyJudge ?? "an earlier judge"}, unranked`
            : ""}
        </span>
        {hidden === 0 && !showAll ? null : (
          <button
            type="button"
            onClick={() => {
              onShowAll(!showAll)
            }}
            className="cursor-pointer text-fg-muted underline-offset-4 hover:underline"
          >
            {showAll
              ? `Only ${String(threshold)} bits and up`
              : `Show all ${String(designs.length)}, including ${String(hidden)} below ${String(threshold)} bits`}
          </button>
        )}
      </div>
    </div>
  )
}
