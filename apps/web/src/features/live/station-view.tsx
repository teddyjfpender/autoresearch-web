"use client"

import { Pause, Play, RotateCcw, ZoomIn, ZoomOut } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import type { StationSlot } from "@/features/console/console"
import { EmptyChart } from "@/features/console/empty-chart"
import { stopOn } from "@/features/console/map-spec"
import { AgentPanel, Rounds, StationFrame } from "@/features/console/station-frame"
import type { StationProgress } from "@/lib/stack-manifest"
import { station } from "@/lib/station"
import { agentPrompt } from "./agent-prompt"
import { GAMES_MAP } from "./games-map"
import { GaugeChart, GaugeNote, GaugePick, GaugeTable, useGauges } from "./gauge"
import { firstPoint, History, pointAt } from "./history"
import type { Settings, Stage } from "./stage"
import { TimeChart } from "./time-chart"

const reading = (value: number | null | undefined, unit: string) =>
  value == null ? "–" : `${value.toLocaleString("en-GB").replace("-", "−")} ${unit}`

/** Sixty times a second, so it writes to the page directly. */
function showFrame(
  root: HTMLElement | null,
  lines: readonly (readonly (number | null)[])[],
  frame: number,
) {
  if (root === null) return
  const at = Math.round(frame)
  const playhead = root.querySelector<HTMLInputElement>("[data-playhead]")
  if (playhead !== null) playhead.value = String(at)
  for (const item of root.querySelectorAll<HTMLElement>("[data-read]"))
    item.textContent = reading(
      lines[Number(item.dataset["read"])]?.[at],
      item.dataset["unit"] ?? "",
    )
}

/** One station, opened in the place of the map: its scene, its measurements and its brief. */
export function StationView({
  id,
  here,
  landed,
  back,
  open,
  pathOf,
  progress,
}: StationSlot & { pathOf: (id: string) => string; progress: StationProgress }) {
  const { next, ...stop } = stopOn(GAMES_MAP, id)
  const { metric, task } = station(id)
  const { rounds = [], chart, levels, history, note } = progress
  const live = progress.live === true
  const gauges = useGauges(progress)
  const measured = gauges.gauges.length > 0
  const rootRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const linesRef = useRef<readonly (readonly (number | null)[])[]>([])
  const [stage, setStage] = useState<Stage | null>(null)
  const [failed, setFailed] = useState(false)
  const [seed, setSeed] = useState(11)
  const [lines, setLines] = useState<readonly (readonly (number | null)[])[]>([])
  const [point, setPoint] = useState(() => (history === undefined ? 0 : firstPoint(history)))
  const [settings, setSettings] = useState<Settings>({
    version: Math.max(0, rounds.length - 1),
    compare: true,
    playing: false,
    speed: 1,
    inspect: false,
    level: 0,
  })
  const change = (next: Partial<Settings>) => {
    setSettings((now) => ({ ...now, ...next }))
  }

  useEffect(() => {
    const host = hostRef.current
    if (!live || !landed || host === null) return
    let gone = false
    let made: Stage | null = null
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    import("./stage")
      .then(({ createStage }) =>
        createStage(host, id, seed, `${station(id).name}, rendered live`, (frame) => {
          showFrame(rootRef.current, linesRef.current, frame)
        }),
      )
      .then((created) => {
        if (gone) {
          created.dispose()
          return
        }
        made = created
        if (created.measure !== undefined) {
          linesRef.current = created.measure
          setLines(created.measure)
        }
        setStage(created)
        if (!still) setSettings((now) => ({ ...now, playing: true }))
      })
      .catch((error: unknown) => {
        console.error(error)
        if (!gone) setFailed(true)
      })
    return () => {
      gone = true
      made?.dispose()
      setStage(null)
    }
  }, [id, live, landed, seed])

  useEffect(() => {
    stage?.set(settings)
  }, [stage, settings])

  // Without a scene there is no playhead running, so the readings start where the lines do.
  useEffect(() => {
    if (live) return
    const playhead = rootRef.current?.querySelector<HTMLInputElement>("[data-playhead]")
    showFrame(rootRef.current, linesRef.current, Number(playhead?.value ?? 0))
  }, [live, settings])

  const moves = (chart !== undefined || id === "grass" || id === "trees") && live
  const shown =
    settings.compare && settings.version > 0 ? [0, settings.version] : [settings.version]

  return (
    <StationFrame
      {...stop}
      ref={rootRef}
      next={{ ...next, href: pathOf(next.id) }}
      here={here}
      onBack={back}
      onOpen={open}
      main={
        <>
          {live ? (
            <>
              <div className="stage" ref={hostRef} data-pair={shown.length === 2 || undefined}>
                {shown.map((index) => (
                  <span key={index}>{rounds[index]?.name}</span>
                ))}
                {failed ? (
                  <p>This scene could not load. The measurements below still work.</p>
                ) : stage === null ? (
                  <p>Loading the scene…</p>
                ) : null}
              </div>
              <div className="stage-tools">
                {moves ? (
                  <>
                    <button
                      type="button"
                      aria-label={settings.playing ? "Pause" : "Play"}
                      disabled={stage === null}
                      onClick={() => {
                        change({ playing: !settings.playing })
                      }}
                    >
                      {settings.playing ? <Pause size={16} /> : <Play size={16} />}
                    </button>
                    <button
                      type="button"
                      aria-pressed={settings.speed < 1}
                      onClick={() => {
                        change({ speed: settings.speed < 1 ? 1 : 0.2 })
                      }}
                    >
                      Slow
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  aria-pressed={settings.compare}
                  onClick={() => {
                    change({ compare: !settings.compare })
                  }}
                >
                  Side by side
                </button>
                {id === "rubble" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSeed(seed + 1)
                    }}
                  >
                    Drop again
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-pressed={settings.inspect}
                    onClick={() => {
                      change({ inspect: !settings.inspect })
                    }}
                  >
                    Wireframe
                  </button>
                )}
                {levels?.map((level, index) => (
                  <button
                    type="button"
                    key={level}
                    aria-pressed={settings.level === index}
                    onClick={() => {
                      change({ level: index })
                    }}
                  >
                    {level}
                  </button>
                ))}
                <div>
                  <button type="button" aria-label="Zoom in" onClick={() => stage?.zoom(0.8)}>
                    <ZoomIn size={16} />
                  </button>
                  <button type="button" aria-label="Zoom out" onClick={() => stage?.zoom(1.25)}>
                    <ZoomOut size={16} />
                  </button>
                  <button type="button" aria-label="Reset the view" onClick={() => stage?.reset()}>
                    <RotateCcw size={16} />
                  </button>
                </div>
              </div>
            </>
          ) : null}
          {chart === undefined ? null : (
            <figure className="series">
              <figcaption>
                {chart.title}
                <div>
                  {shown.map((index) => (
                    <span key={index} data-kind={index === settings.version ? "now" : "original"}>
                      {rounds[index]?.name}{" "}
                      <b data-read={index} data-unit={chart.unit}>
                        –
                      </b>
                    </span>
                  ))}
                </div>
              </figcaption>
              {lines.length === 0 ? (
                <div className="time-chart" />
              ) : (
                <TimeChart
                  key={seed}
                  lines={lines}
                  version={settings.version}
                  compare={settings.compare}
                  chart={chart}
                  onSeek={(frame) => {
                    change({ playing: false })
                    stage?.seek(frame)
                    showFrame(rootRef.current, linesRef.current, frame)
                  }}
                />
              )}
            </figure>
          )}
          {history === undefined ? null : (
            <History
              history={history}
              point={point}
              onPoint={(next) => {
                setPoint(next)
                const at = String(history.points[next]?.[0])
                const version = rounds.findLastIndex((round) => (round.at ?? "~") <= at)
                if (version >= 0) change({ version })
              }}
            />
          )}
          {measured ? (
            <>
              <GaugePick view={gauges} />
              <GaugeChart view={gauges} />
              <GaugeTable view={gauges} />
            </>
          ) : chart !== undefined || history !== undefined ? null : live ? (
            <p className="note">Nothing measured yet. {metric}</p>
          ) : (
            <EmptyChart metric={metric} task={task} />
          )}
          {live || measured ? null : <p className="note">{note}</p>}
        </>
      }
      aside={
        <>
          <AgentPanel
            summary="The goal, what has been tried, every figure and the rules, in one message."
            prompt={agentPrompt(id, progress)}
          />
          {measured ? <GaugeNote view={gauges} /> : null}
          {rounds.length === 0 ? null : (
            <Rounds
              rounds={rounds}
              chosen={settings.version}
              onChoose={(index) => {
                const at = rounds[index]?.at
                change({ version: index })
                if (history !== undefined && at !== undefined) setPoint(pointAt(history, at))
              }}
            />
          )}
        </>
      }
    />
  )
}
