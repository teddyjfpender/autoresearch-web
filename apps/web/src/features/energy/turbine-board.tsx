"use client"

import { Tabs, TabsPanel } from "@autoresearch/ui/components/tabs"
import { useEffect, useState, type ReactNode } from "react"

import type { TurbineEntry } from "@/data/turbine/source"

import { registerTabs } from "../site/scroll"
import { TurbineCharts } from "./turbine-charts"
import { TurbineDesigns } from "./turbine-designs"
import { TurbineLeaderboard } from "./turbine-leaderboard"
import { scoredDesigns } from "./turbine-shared"

const TABS = ["leaderboard", "designs", "about", "details"] as const
type Tab = (typeof TABS)[number]
const ROOT = "board"
const isTab = (value: string): value is Tab => TABS.some((tab) => tab === value)

/** The turbine mission's body: the leaderboard with its chart, the best designs drawn, then the brief. */
export function TurbineBoard({
  designs,
  about,
  details,
}: {
  designs: readonly TurbineEntry[]
  about: ReactNode
  details: ReactNode
}) {
  const [tab, setTab] = useState<Tab>("leaderboard")
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    const fromHash = () => {
      const id = window.location.hash.slice(1)
      if (isTab(id)) setTab(id)
    }
    const frame = requestAnimationFrame(fromHash)
    window.addEventListener("hashchange", fromHash)
    const unregister = registerTabs(ROOT, TABS, (id) => {
      if (isTab(id)) setTab(id)
    })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("hashchange", fromHash)
      unregister()
    }
  }, [])

  return (
    <div id={ROOT} className="scroll-mt-24">
      <Tabs
        aria-label="Mission"
        value={tab}
        onValueChange={(next) => {
          setTab(next)
          window.history.replaceState(null, "", `#${next}`)
        }}
        items={[
          { value: "leaderboard", label: "Leaderboard", meta: scoredDesigns(designs).length },
          { value: "designs", label: "Designs" },
          { value: "about", label: "About" },
          { value: "details", label: "Details" },
        ]}
      >
        <TabsPanel value="leaderboard" id="leaderboard" className="space-y-4">
          <TurbineCharts designs={designs} selected={selected} />
          <TurbineLeaderboard designs={designs} selected={selected} onSelect={setSelected} />
        </TabsPanel>
        <TabsPanel value="designs" id="designs">
          <TurbineDesigns designs={designs} />
        </TabsPanel>
        <TabsPanel value="about" id="about">
          {about}
        </TabsPanel>
        <TabsPanel value="details" id="details">
          {details}
        </TabsPanel>
      </Tabs>
    </div>
  )
}
