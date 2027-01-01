"use client"

import "@/features/live/live.css"
import "@/features/live/runs.css"

import { Container } from "@autoresearch/ui/components/layout"
import { Tabs, TabsPanel } from "@autoresearch/ui/components/tabs"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { ArrowRight } from "lucide-react"
import type { Route } from "next"
import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"

import {
  isVerified,
  leaderboard,
  roundsOn,
  stageMeans,
  submissionResults,
  type StwoEthereumChallenge,
} from "@/data/stwo-ethereum/source"
import { lineStyle } from "@/features/console/line"
import { RunNote, RunsChart } from "@/features/live/runs"
import { useRuns, type Runs } from "@/features/live/use-runs"
import { routes } from "@/lib/routes"
import type { StationProgress } from "@/lib/stack-manifest"

import { ChallengeHeader } from "../challenge/challenge-header"
import { MissionFacts } from "../challenge/mission-facts"
import { registerTabs } from "../site/scroll"
import { BlockMatrix, LeaderboardTable, PartialRuns, SubmissionsTable } from "./eth-tables"
import { StageChart } from "./stage-chart"

const TABS = ["leaderboard", "rounds", "about", "details"] as const
type Tab = (typeof TABS)[number]
const isTab = (value: string): value is Tab => TABS.some((tab) => tab === value)

/** Improvement over time, drawn by the same chart as the station on the Starknet map. */
function Progress({ runs, color }: { runs: Runs; color: string | undefined }) {
  return (
    <div
      className="mission-runs rounded-2xl border border-line p-4 sm:p-6"
      style={lineStyle(color)}
    >
      <RunsChart runs={runs} />
      <RunNote runs={runs} />
      <p className="mt-4 border-t border-line pt-3 text-xs text-fg-faint">
        {runs.series.note} A ring marks a run that is not a verified result. The interval is about
        small and large blocks, not about noise between runs.
      </p>
    </div>
  )
}

/** The Ethereum mission: how the scored mean has moved, where its time goes and every run behind it. */
export function EthView({
  challenge,
  progress,
  station,
  about,
  details,
}: {
  challenge: StwoEthereumChallenge
  /** The same runs as the chart draws them. */
  progress: StationProgress
  /** Its place on the Starknet map. */
  station: { href: Route; color: string | undefined }
  about: ReactNode
  details: ReactNode
}) {
  const [tab, setTab] = useState<Tab>("leaderboard")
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

  const runs = useRuns(progress)
  const hardware = runs.series.id
  const rounds = roundsOn(challenge, hardware)
  const chosen = rounds[runs.point]
  const submitted = submissionResults(challenge, hardware)
  // The headline is always about one card, whatever the chart shows.
  const record = leaderboard(challenge)[0]
  const reference = roundsOn(challenge)[0]
  const split = challenge.rounds.find((round) => stageMeans(round) !== null)
  const choose = (id: string) => {
    const at = rounds.findIndex((round) => round.id === id)
    if (at >= 0) runs.setPoint(at)
  }

  return (
    <>
      <ChallengeHeader
        slug={challenge.slug}
        program="Cryptography"
        status={challenge.status}
        name="Stwo"
        lead={
          record === undefined
            ? null
            : {
                verb: "proves an Ethereum block in",
                value: `${formatNumber(record.mean, 2)} s`,
                count: { to: record.mean, decimals: 2, suffix: " s" },
                label: "on average, from receiving it to one verified proof",
                hint: `Mean of 15 blocks on ${challenge.hardware} · every root accepted by an independent CPU receiver · ${record.label}, ${record.date}`,
              }
        }
        switcher={
          <Link
            href={station.href}
            className="group/map inline-flex items-center gap-2 text-sm underline decoration-line-strong underline-offset-4 hover:decoration-fg"
          >
            See it on the Starknet map
            <ArrowRight className="size-3.5 transition-transform duration-200 group-hover/map:translate-x-0.5" />
          </Link>
        }
        aside={
          <MissionFacts
            href={routes.challengeSection(challenge.slug, "rounds")}
            facts={[
              {
                label: "Record",
                value: record === undefined ? "—" : `${formatNumber(record.mean, 2)} s mean`,
                hint:
                  record === undefined
                    ? "no complete basket yet"
                    : `${record.label} · 15/15 blocks`,
              },
              {
                label: "So far",
                value:
                  record === undefined || reference === undefined
                    ? "—"
                    : `${formatNumber((1 - record.mean / reference.mean) * 100, 1)}% less time`,
                hint:
                  reference === undefined
                    ? "no reference yet"
                    : `from ${formatNumber(reference.mean, 2)} s at the ${reference.label.toLowerCase()}`,
              },
              {
                label: "Next target",
                value: record === undefined ? "—" : `Under ${formatNumber(record.mean, 2)} s`,
                hint: "all 15 roots accepted, on one card",
                emphasis: true,
              },
            ]}
          />
        }
        description={
          <>
            Prove fifteen real Ethereum blocks with Stwo RV64, end to end. Each block arrives as a{" "}
            <em>ticket</em>: the block and the state it reads, with nothing prepared in advance. The
            prover executes it, admits it, proves it on the GPU and folds every proof into one{" "}
            <em>root</em>, a single recursive proof that an independent CPU verifier accepts. The
            score is the mean time from ticket to root, so a faster kernel counts only as far as it
            shortens the whole path.
          </>
        }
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
              {
                value: "leaderboard",
                label: "Leaderboard",
                meta: submitted.filter((row) => isVerified(row.submission)).length,
              },
              { value: "rounds", label: "Rounds", meta: rounds.length },
              { value: "about", label: "About" },
              { value: "details", label: "Details" },
            ]}
          >
            <TabsPanel value="leaderboard" id="leaderboard" className="space-y-4">
              <Progress runs={runs} color={station.color} />
              <LeaderboardTable
                challenge={challenge}
                hardware={hardware}
                chosen={chosen?.submission}
                onChoose={choose}
              />
              {split === undefined ? null : <StageChart round={split} blocks={challenge.blocks} />}
            </TabsPanel>
            <TabsPanel value="rounds" id="rounds" className="space-y-4">
              <Progress runs={runs} color={station.color} />
              <SubmissionsTable
                challenge={challenge}
                hardware={hardware}
                chosen={chosen?.id}
                onChoose={choose}
              />
              <BlockMatrix challenge={challenge} hardware={hardware} />
              <PartialRuns challenge={challenge} />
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
