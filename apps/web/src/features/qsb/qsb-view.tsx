"use client"

import { Container } from "@autoresearch/ui/components/layout"
import { SegmentedControl } from "@autoresearch/ui/components/segmented-control"
import { Tabs, TabsPanel } from "@autoresearch/ui/components/tabs"
import { formatNumber } from "@autoresearch/ui/lib/format"
import { useEffect, useState, type ReactNode } from "react"

import {
  cheapestAt,
  designLabel,
  ORIGINAL_SPEND,
  TIERS,
  USD_PER_SAT,
  type QsbChallenge,
  type QsbTier,
} from "@/data/qsb/source"
import { routes } from "@/lib/routes"

import { ChallengeHeader, type HeaderLead } from "../challenge/challenge-header"
import { MissionFacts } from "../challenge/mission-facts"
import { registerTabs } from "../site/scroll"
import { QsbChart } from "./qsb-chart"
import { QsbTable } from "./qsb-table"

const TABS = ["leaderboard", "about", "details"] as const
type Tab = (typeof TABS)[number]
const isTab = (value: string): value is Tab => TABS.some((tab) => tab === value)

/**
 * The QSB mission on one route. A security tier picks the bit floor; the title states the
 * cheapest deep-verified design at or above it, and the board shows the designs that reach it.
 */
export function QsbView({
  challenge,
  about,
  details,
}: {
  challenge: QsbChallenge
  about: ReactNode
  details: ReactNode
}) {
  const designs = challenge.designs
  const tiers = TIERS.filter((t) => cheapestAt(designs, t.bits) !== null)
  const [tierId, setTierId] = useState(tiers[0]?.id ?? "")
  const tier = tiers.find((t) => t.id === tierId) ?? tiers[0]
  const [tab, setTab] = useState<Tab>("leaderboard")
  const [selected, setSelected] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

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

  if (tier === undefined) return null
  const configA = challenge.configA

  // Every tier's title sentence is reserved, so switching never moves the page.
  const leadOf = (t: QsbTier): HeaderLead | null => {
    const record = cheapestAt(designs, t.bits)
    if (record === null) return null
    const hours = record.cost.gpu_hours_rtx4090
    // Against what the original mainnet spend cost, at the low end of its range.
    const [low, high] = ORIGINAL_SPEND.usd()
    const ours = record.score.sats * USD_PER_SAT
    const times = low / ours
    const usd = (n: number) => `$${formatNumber(n, 0)}`
    const bits = record.score.preimage_bits
    const paper = configA.preimageBits
    return {
      value: `${formatNumber(times, 1)}×`,
      count: { to: Number(times.toFixed(1)), decimals: 1, suffix: "×" },
      label:
        bits < paper
          ? `cheaper than the original mainnet spend, at ${formatNumber(bits, 1)} instead of its ${formatNumber(paper, 1)} bits of security`
          : bits < paper + 1
            ? "cheaper than the original mainnet spend, at the same security"
            : `cheaper than the original mainnet spend, with more security (${formatNumber(bits, 1)} vs ${formatNumber(paper, 1)} bits)`,
      hint: `${usd(ours)} per spend, fees plus GPU time; the original mainnet spend cost ≈${usd(low)}–${usd(high)} · ${formatNumber(record.score.sats, 0)} sats: ${formatNumber(record.cost.total_vbytes, 0)} vB at ${String(challenge.judge.feeSatPerVbyte)} sat/vB + ${formatNumber(hours, 2)} RTX 4090-hours at $0.69 · ${record.id}`,
    }
  }

  const record = cheapestAt(designs, tier.bits)
  const reaching = designs.filter((d) => d.score.preimage_bits >= tier.bits)

  return (
    <>
      <ChallengeHeader
        slug={challenge.slug}
        program="Cryptography"
        status={challenge.status}
        name={challenge.name}
        lead={leadOf(tier)}
        alternates={tiers
          .filter((t) => t.id !== tier.id)
          .map((t) => ({ id: t.id, lead: leadOf(t), description: t.why }))}
        switcher={
          <SegmentedControl
            aria-label="Security level"
            size="sm"
            tone="accent"
            value={tier.id}
            onValueChange={(next) => {
              setTierId(next)
              setSelected(null)
            }}
            options={tiers.map((t) => ({ value: t.id, label: `${t.name} security` }))}
          />
        }
        meta={
          challenge.source.published
            ? undefined
            : "Snapshot of the local research checkout; the challenge is not on GitHub yet."
        }
        aside={
          <MissionFacts
            href={routes.challengeSection(challenge.slug, "details")}
            facts={[
              {
                label: "Record",
                value: record === null ? "—" : designLabel(record.design),
                hint:
                  record === null
                    ? "no design reaches this level"
                    : `${record.id} · ${formatNumber(record.score.preimage_bits, 2)} bits`,
              },
              {
                label: "Tried",
                value: `${String(challenge.runs.designs)} designs judged`,
                hint: `${String(challenge.runs.current)} runs under ${challenge.judge.name} · ${String(challenge.runs.history)} more from earlier judges, unranked`,
              },
              {
                label: "Next target",
                value:
                  record === null
                    ? `Any design ≥ ${String(tier.bits)} bits`
                    : `Under ${formatNumber(record.score.sats, 0)} sats`,
                hint: `at ${String(tier.bits)} bits or more, deep-verified`,
                emphasis: true,
              },
            ]}
          />
        }
        description={tier.why}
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
              { value: "leaderboard", label: "Leaderboard", meta: reaching.length },
              { value: "about", label: "About" },
              { value: "details", label: "Details" },
            ]}
          >
            <TabsPanel value="leaderboard" id="leaderboard" className="space-y-4">
              <QsbChart
                challenge={challenge}
                threshold={tier.bits}
                record={record?.id ?? null}
                selected={selected}
              />
              <QsbTable
                designs={designs}
                threshold={tier.bits}
                showAll={showAll}
                onShowAll={setShowAll}
                selected={selected}
                onSelect={setSelected}
              />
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
