"use client"

import { Container } from "@autoresearch/ui/components/layout"
import { Tabs, TabsPanel } from "@autoresearch/ui/components/tabs"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { useEffect, useState, type ReactNode } from "react"

import {
  isVerified,
  leaderboard,
  stageMeans,
  submissionName,
  submissionResults,
  type StwoEthereumChallenge,
} from "@/data/stwo-ethereum/source"
import { routes } from "@/lib/routes"

import { ChallengeHeader } from "../challenge/challenge-header"
import { MissionFacts } from "../challenge/mission-facts"
import { registerTabs } from "../site/scroll"
import { BlockMatrix, LeaderboardTable, SubmissionsTable } from "./eth-tables"
import { ProgressChart } from "./progress-chart"
import { StageChart } from "./stage-chart"

const TABS = ["leaderboard", "rounds", "about", "details"] as const
type Tab = (typeof TABS)[number]
const isTab = (value: string): value is Tab => TABS.some((tab) => tab === value)

/** The Ethereum mission: the scored mean and where its time goes, then every round behind it. */
export function EthView({
  challenge,
  about,
  details,
}: {
  challenge: StwoEthereumChallenge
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

  const board = leaderboard(challenge)
  const submitted = submissionResults(challenge)
  const inProgress = submitted.filter((row) => row.submission.state === "open")
  // The fastest open PR: what is being worked on towards the next target.
  const chaser = inProgress.toSorted((a, b) => a.head.mean - b.head.mean)[0]
  const record = board[0]
  const split = challenge.rounds
    .filter((r) => r.boundary === "ticket")
    .find((r) => stageMeans(r) !== null)
  const stages = split === undefined ? null : stageMeans(split)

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
                label: "Split",
                value:
                  stages === null
                    ? "—"
                    : `${formatNumber(stages.proving, 1)} s proving · ${formatNumber(stages.admission, 1)} s admission`,
                hint:
                  stages === null
                    ? "no stage split published"
                    : `${formatNumber(stages.execution, 2)} s guest execution · ${formatNumber(stages.publication, 2)} s publication`,
              },
              {
                label: "Next target",
                value: "One build, under 30 s",
                hint:
                  chaser === undefined
                    ? "no submission in progress"
                    : `${submissionName(chaser.submission)} in progress, ${formatNumber(chaser.head.mean, 1)} s reported, unverified`,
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
              { value: "rounds", label: "Rounds", meta: challenge.rounds.length },
              { value: "about", label: "About" },
              { value: "details", label: "Details" },
            ]}
          >
            <TabsPanel value="leaderboard" id="leaderboard" className="space-y-4">
              {split === undefined ? null : <StageChart round={split} blocks={challenge.blocks} />}
              <LeaderboardTable challenge={challenge} />
            </TabsPanel>
            <TabsPanel value="rounds" id="rounds" className="space-y-4">
              <ProgressChart challenge={challenge} />
              <SubmissionsTable challenge={challenge} />
              <BlockMatrix challenge={challenge} />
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
