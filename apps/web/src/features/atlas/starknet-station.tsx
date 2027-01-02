"use client"

import type { StationSlot } from "@/features/console/console"
import { EmptyChart } from "@/features/console/empty-chart"
import { stopOn } from "@/features/console/map-spec"
import { AgentPanel, Rounds, StationFrame, WaysIn } from "@/features/console/station-frame"
import { GaugeChart, GaugeNote, GaugePick, GaugeTable, useGauges } from "@/features/live/gauge"
import { History } from "@/features/live/history"
import { RaceChart, RaceNote, RacePick, RaceTable } from "@/features/live/race"
import { RunNote, RunsChart, RunsTable } from "@/features/live/runs"
import { useRace } from "@/features/live/use-race"
import { useRuns } from "@/features/live/use-runs"
import type { StationProgress } from "@/lib/stack-manifest"
import { station, waysIn } from "@/lib/station"
import { STARKNET_MAP } from "./starknet-map"
import { starknetPrompt } from "./starknet-prompt"

/** The first is the one to take. */
function waysToStart(id: string) {
  const { guide } = station(id)
  const ways = waysIn(id)
  return guide === undefined ? ways : [{ id: "guide", ...guide }, ...ways]
}

const NOTHING: StationProgress = { note: "" }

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
  const { input, output, metric, task, status, repo, implementations, finish } = station(id)
  const { rounds = [], history, note, label, runs: home } = progress ?? {}
  /** Runs on named hardware have a table, which then stands in for the list beside the chart. */
  const race = useRace(progress ?? NOTHING)
  const gauges = useGauges(progress ?? NOTHING)
  const measured = gauges.gauges.length > 0
  const table = label !== undefined || race.race !== undefined || measured
  const runs = useRuns(progress ?? NOTHING)
  const { point, setPoint } = runs
  const sources =
    implementations.length > 0
      ? [...implementations]
      : repo === ""
        ? []
        : [{ name: "Source", href: `https://github.com/${repo}` }]
  if (home !== undefined)
    sources.push({ name: `Runs: ${home}`, href: `https://github.com/${home}` })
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
          {measured ? (
            <>
              <GaugePick view={gauges} />
              <GaugeChart view={gauges} />
              <GaugeTable view={gauges} />
            </>
          ) : race.race !== undefined ? (
            <>
              <RacePick view={race} />
              <RaceChart view={race} />
              <RaceTable view={race} />
            </>
          ) : history === undefined ? (
            <EmptyChart metric={metric} task={task} />
          ) : table ? (
            <>
              <RunsChart runs={runs} />
              <RunsTable runs={runs} />
            </>
          ) : (
            <History history={history} point={point} onPoint={setPoint} />
          )}
          {note === undefined || table ? null : <p className="note">{note}</p>}
          {/* An empty chart already says both, and a table needs the room. */}
          {(history === undefined && finish.length === 0) || table ? null : (
            <div className="brief">
              {finish.length > 0 ? null : (
                <div>
                  <small>Metric</small>
                  <b>{metric}</b>
                </div>
              )}
              {history === undefined ? null : (
                <div>
                  <small>First experiment</small>
                  <p>{task}</p>
                </div>
              )}
              {finish.length === 0 ? null : (
                <div>
                  <small>Finished means</small>
                  <ul>
                    {finish.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {table ? null : (
            <p className="sources">
              <span>{status}</span>
              {sources.length === 0 ? "Public source link pending" : null}
              {sources.map((item) => (
                <a key={item.name} href={item.href}>
                  {item.name} ↗
                </a>
              ))}
            </p>
          )}
        </>
      }
      aside={
        <>
          <AgentPanel
            summary="The goal, the first experiment, every run so far and the rules, in one message."
            prompt={starknetPrompt(id, progress)}
          />
          {measured ? (
            <GaugeNote view={gauges} />
          ) : race.race !== undefined ? (
            <RaceNote view={race} />
          ) : table ? (
            <RunNote runs={runs} />
          ) : rounds.length === 0 ? null : (
            <Rounds rounds={rounds} chosen={point} onChoose={setPoint} />
          )}
          <WaysIn
            ways={[
              ...waysToStart(id),
              ...(table ? sources.map(({ name, href }) => ({ id: name, label: name, href })) : []),
            ]}
          />
        </>
      }
    />
  )
}
