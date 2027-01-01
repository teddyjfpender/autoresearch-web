"use client"

import { Container } from "@autoresearch/ui/components/layout"
import { SegmentedControl } from "@autoresearch/ui/components/segmented-control"
import { Tabs, TabsPanel } from "@autoresearch/ui/components/tabs"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { useEffect, useState, type ReactNode } from "react"

import {
  bestRun,
  bestScreen,
  latestRuns,
  TRACK_LABEL,
  type IbexChallenge,
  type IbexTrack,
} from "@/data/ibex/source"
import { routes } from "@/lib/routes"

import { ChallengeHeader, type HeaderLead } from "../challenge/challenge-header"
import { MissionFacts, type MissionFact } from "../challenge/mission-facts"
import { registerTabs } from "../site/scroll"
import { IbexBoard } from "./ibex-board"
import { IbexChart } from "./ibex-chart"
import { IbexRouted } from "./ibex-routed"
import { IbexRuns } from "./ibex-runs"
import { IbexTable } from "./ibex-table"

const TABS = ["leaderboard", "inside", "runs", "about", "details"] as const
type Tab = (typeof TABS)[number]
const isTab = (value: string): value is Tab => TABS.some((tab) => tab === value)

const TRACKS: readonly IbexTrack[] = ["alu", "multiplier", "register_file", "pipeline"]

/** Tracks opened in the v2 epoch: screened against the combined v1 leader, not yet ranked. */
const V2_TRACKS: ReadonlySet<IbexTrack> = new Set(["register_file", "pipeline"])

const WHY: Record<IbexTrack, string> = {
  alu: "The arithmetic logic unit: adds, compares, shifts and logic, on every instruction's path. Every candidate is proven equivalent to Ibex's ALU on all inputs and all five outputs, then the whole core is synthesised next to the reference in the same run.",
  multiplier:
    "The fast multiplier and divider. A candidate must match Ibex cycle for cycle, outputs and handshakes included, under an unbounded sequential proof before it is synthesised.",
  register_file:
    "The 31 × 32-bit register file, the largest block in the core. New in the v2 epoch: each design is proved against Ibex's register file across arbitrary reads, writes and resets, then the whole core is synthesised next to the combined v1 leader (the best ALU and multiplier together). Latch-based designs are smaller but have not yet passed native CoreMark replay, so none is promoted.",
  pipeline:
    "Scheduling, forwarding and control across the core. In the v2 epoch, execution-stage changes are proved against Ibex's execution block and screened against the combined v1 leader; whole-core ISA refinement is still missing, so nothing here is ranked.",
}

/**
 * The Ibex mission on one route. A track picks the part of the core; the title states the best
 * measured area × delay against the pinned reference, and the board places each design on the
 * area–delay plane.
 */
export function IbexView({
  challenge,
  about,
  details,
}: {
  challenge: IbexChallenge
  about: ReactNode
  details: ReactNode
}) {
  const runs = challenge.runs
  const [track, setTrack] = useState<IbexTrack>("alu")
  const [tab, setTab] = useState<Tab>("leaderboard")
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1)
      if (isTab(id)) setTab(id)
    }
    const frame = requestAnimationFrame(fromHash)
    window.addEventListener("hashchange", fromHash)
    const unregister = registerTabs("board", TABS, (id) => {
      if (isTab(id)) setTab(id)
    })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("hashchange", fromHash)
      unregister()
    }
  }, [])

  const titles = Object.fromEntries(
    Object.values(challenge.submissions)
      .filter((s) => s.track === track && s.title !== null)
      .map((s) => [s.id, s.title ?? s.id]),
  )

  const leadOf = (t: IbexTrack): HeaderLead => {
    if (V2_TRACKS.has(t)) {
      const screen = bestScreen(runs, t)
      if (screen?.improvement == null)
        return {
          verb: `keeps its ${TRACK_LABEL[t].toLowerCase()}`,
          value: "research-only",
          label: "no design screened yet",
          hint: "v2 designs are proved first, then screened against the combined v1 leader.",
        }
      const better = screen.improvement > 1
      return {
        verb: `has a ${TRACK_LABEL[t].toLowerCase()}`,
        value: `${formatNumber(screen.improvement, 3)}×`,
        count: { to: Number(screen.improvement.toFixed(3)), decimals: 3, suffix: "×" },
        label: better
          ? "better in area × delay than the combined leader, unranked"
          : "area × delay of its best screen against the combined leader, unranked",
        hint: `${screen.id}: ${formatNumber(screen.candidate.areaKge ?? 0, 2)} vs ${formatNumber(screen.baseline.areaKge ?? 0, 2)} kGE · ${formatNumber(screen.candidate.delayNs ?? 0, 4)} vs ${formatNumber(screen.baseline.delayNs ?? 0, 4)} ns · one paired whole-core screen against the best v1 ALU and multiplier combined · v2 does not rank yet`,
      }
    }
    const best = bestRun(runs, t)
    if (best?.improvement == null || best.improvement <= 1) {
      const proved = runs.filter((r) => r.track === t && r.gates.proof === "proved").length
      const rejected = runs.filter((r) => r.track === t && r.status === "rejected").length
      return {
        verb: `has a ${TRACK_LABEL[t].toLowerCase()} track with`,
        value: "0",
        label: "ranked candidates so far",
        hint: `${String(proved)} runs proved the reference equivalent · ${String(rejected)} rejected while the sequential proof was hardened · no candidate synthesised yet`,
      }
    }
    const recorded = best.recorded ? "recorded in the ledger" : "measured, not yet recorded"
    return {
      verb: `has ${t === "alu" ? "an ALU" : "a multiplier"}`,
      value: `${formatNumber(best.improvement, 3)}×`,
      count: { to: Number(best.improvement.toFixed(3)), decimals: 3, suffix: "×" },
      label: "smaller in area × delay than lowRISC's, proven equivalent",
      hint: `${best.id}: ${formatNumber(best.candidate.areaKge ?? 0, 2)} vs ${formatNumber(best.baseline.areaKge ?? 0, 2)} kGE · ${formatNumber(best.candidate.delayNs ?? 0, 4)} vs ${formatNumber(best.baseline.delayNs ?? 0, 4)} ns · against the reference synthesised in the same run and flow · Nangate45 mapped synthesis, pre-route · ${recorded}`,
    }
  }

  const facts = (t: IbexTrack): MissionFact[] => {
    const best = bestRun(runs, t)
    const inTrack = runs.filter((r) => r.track === t)
    const designs = new Set(inTrack.map((r) => r.id)).size
    return [
      {
        label: "Record",
        value: V2_TRACKS.has(t)
          ? (titles[bestScreen(runs, t)?.id ?? ""] ?? bestScreen(runs, t)?.id ?? "Nothing screened")
          : best === null
            ? "Ibex reference"
            : (titles[best.id] ?? best.id),
        hint: V2_TRACKS.has(t)
          ? "best unranked screen against the combined leader"
          : best?.improvement == null
            ? "nothing has beaten the reference yet"
            : `${best.id} · ${formatNumber(best.improvement, 3)}× · ${best.recorded ? "recorded" : "not yet recorded"}`,
      },
      {
        label: "Tried",
        value: `${String(designs)} ${designs === 1 ? "design" : "designs"}, ${String(inTrack.length)} runs`,
        hint: `${String(inTrack.filter((r) => r.gates.proof === "proved").length)} proved equivalent · ${String(inTrack.filter((r) => r.gates.synthesis === "pass").length)} measured`,
      },
      {
        label: "Next target",
        value:
          t === "pipeline"
            ? "A refinement harness"
            : t === "register_file"
              ? "Promote a latch file"
              : best?.improvement == null
                ? "Beat ×1.00 area × delay"
                : `Beat ×${formatNumber(best.improvement, 3)}`,
        hint:
          t === "pipeline"
            ? "ISA/RVFI checking before any ranking"
            : t === "register_file"
              ? "latch designs save ~16–18% area but must pass CoreMark and close timing"
              : "proved equivalent, timing closed at 4 ns",
        emphasis: true,
      },
    ]
  }

  const routed = new Set(challenge.physical.flatMap((p) => p.components))
  const measuredCount = latestRuns(runs, track).filter(
    (r) => r.improvement !== null && r.architecture !== "upstream-ibex",
  ).length

  return (
    <>
      <ChallengeHeader
        slug={challenge.slug}
        program="Chips"
        status={challenge.status}
        name={challenge.name}
        lead={leadOf(track)}
        alternates={TRACKS.filter((t) => t !== track).map((t) => ({
          id: t,
          lead: leadOf(t),
          description: WHY[t],
        }))}
        switcher={
          <SegmentedControl
            aria-label="Track"
            size="sm"
            tone="accent"
            value={track}
            onValueChange={(next) => {
              setTrack(next)
              setSelected(null)
            }}
            options={TRACKS.map((t) => ({ value: t, label: TRACK_LABEL[t] }))}
          />
        }
        meta={
          challenge.source.published
            ? undefined
            : "Snapshot of the local research checkout; the challenge has no public repository yet."
        }
        aside={
          <MissionFacts
            href={routes.challengeSection(challenge.slug, "details")}
            facts={facts(track)}
          />
        }
        description={WHY[track]}
      />
      <Container className="pb-24">
        <div id="board" className="scroll-mt-24">
          <Tabs
            aria-label="Mission"
            value={tab}
            onValueChange={(next) => {
              setTab(next)
              window.history.replaceState(null, "", `#${next}`)
            }}
            items={[
              { value: "leaderboard", label: "Leaderboard", meta: measuredCount },
              { value: "inside", label: "Inside" },
              { value: "runs", label: "Runs", meta: runs.length },
              { value: "about", label: "About" },
              { value: "details", label: "Details" },
            ]}
          >
            <TabsPanel value="leaderboard" id="leaderboard" className="space-y-8">
              <IbexRouted pairs={challenge.physical} />
              <IbexChart
                runs={runs}
                track={track}
                titles={titles}
                selected={selected}
                onSelect={setSelected}
              />
              <IbexTable
                runs={runs}
                track={track}
                titles={titles}
                selected={selected}
                onSelect={setSelected}
              />
            </TabsPanel>
            <TabsPanel value="inside" id="inside">
              <IbexBoard challenge={challenge} />
            </TabsPanel>
            <TabsPanel value="runs" id="runs">
              <IbexRuns runs={runs} routed={routed} />
            </TabsPanel>
            <TabsPanel value="about" id="about">
              {about}
            </TabsPanel>
            <TabsPanel value="details" id="details">
              {details}
            </TabsPanel>
          </Tabs>
        </div>
      </Container>
    </>
  )
}
