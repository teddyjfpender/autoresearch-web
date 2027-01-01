"use client"

import { useState } from "react"

import type { StationSlot } from "@/features/console/console"
import { EmptyChart } from "@/features/console/empty-chart"
import { stopOn } from "@/features/console/map-spec"
import { AgentPanel, Rounds, StationFrame, WaysIn } from "@/features/console/station-frame"
import { History } from "@/features/live/history"
import { OPEN_STATION } from "@/data/stack"
import type { StationProgress } from "@/lib/stack-manifest"
import { station, waysIn } from "@/lib/station"
import { STARKNET_MAP } from "./starknet-map"
import { starknetPrompt } from "./starknet-prompt"

/** The first is the one to take. A mission that is open already has a place for better versions. */
function waysToStart(id: string) {
  const { guide } = station(id)
  const ways = waysIn(id)
  if (id === OPEN_STATION)
    return [
      {
        id: "mission",
        label: "Enter the open mission",
        href: "https://autoresearch.fun/missions/stwo-ethereum",
      },
      ...ways.slice(1),
    ]
  return guide === undefined ? ways : [{ id: "guide", ...guide }, ...ways]
}

/** One layer of the stack: what goes in and out, every run so far, and how to start. */
export function StarknetStation({
  id,
  here,
  back,
  open,
  pathOf,
  progress,
}: StationSlot & { pathOf: (id: string) => string; progress: StationProgress | undefined }) {
  const { next, ...stop } = stopOn(STARKNET_MAP, id)
  const { input, output, metric, task, status, repo, implementations } = station(id)
  const { rounds = [], history, note, runs } = progress ?? {}
  const [point, setPoint] = useState(Math.max(0, rounds.length - 1))
  const sources =
    implementations.length > 0
      ? [...implementations]
      : repo === ""
        ? []
        : [{ name: "Source", href: `https://github.com/${repo}` }]
  if (runs !== undefined)
    sources.push({ name: `Runs: ${runs}`, href: `https://github.com/${runs}` })
  return (
    <StationFrame
      {...stop}
      next={{ ...next, href: pathOf(next.id) }}
      here={here}
      onBack={back}
      onOpen={open}
      main={
        <>
          <div className="handoff">
            <div>
              <small>Input</small>
              {input}
            </div>
            <i />
            <div>
              <small>Output</small>
              {output}
            </div>
          </div>
          {history === undefined ? (
            <EmptyChart metric={metric} task={task} />
          ) : (
            <History history={history} point={point} onPoint={setPoint} />
          )}
          {note === undefined ? null : <p className="note">{note}</p>}
          {/* An empty chart already says both. */}
          {history === undefined ? null : (
            <div className="brief">
              <div>
                <small>Metric</small>
                <b>{metric}</b>
              </div>
              <div>
                <small>First experiment</small>
                <p>{task}</p>
              </div>
            </div>
          )}
          <p className="sources">
            <span>{status}</span>
            {sources.length === 0 ? "Public source link pending" : null}
            {sources.map((item) => (
              <a key={item.name} href={item.href}>
                {item.name} ↗
              </a>
            ))}
          </p>
        </>
      }
      aside={
        <>
          <AgentPanel
            summary="The goal, the first experiment, every run so far and the rules, in one message."
            prompt={starknetPrompt(id, progress)}
          />
          {rounds.length === 0 ? null : (
            <Rounds rounds={rounds} chosen={point} onChoose={setPoint} />
          )}
          <WaysIn ways={waysToStart(id)} />
        </>
      }
    />
  )
}
