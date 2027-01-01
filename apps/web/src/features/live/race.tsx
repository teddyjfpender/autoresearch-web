"use client"

import { useEffect, useRef, useState } from "react"
import type { CSSProperties } from "react"

import type { Race, Spread } from "@/lib/stack-manifest"
import {
  against,
  againstHead,
  better,
  headline,
  highOf,
  inUnit,
  lowOf,
  measure,
  onScale,
  others,
  overall,
  read,
  rival,
  verdict,
  versusHead,
} from "./race-data"
import { RacePlot } from "./race-plot"
import type { PlotLine } from "./race-plot"
import type { RaceView } from "./use-race"
import "./race.css"

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
})
const dated = (at: string) => {
  const time = Date.parse(`${at}Z`)
  return `${day.format(time).replace(" ", "\u00A0")} ${clock.format(time)}`
}
/** From low to high, with the unit once. */
const range = (spread: Spread, unit: (value: number) => string) =>
  `${unit(lowOf(spread)).replace(/[^\d.,]+$/, "")}–${unit(highOf(spread))}`
const unique = (values: readonly string[]) => [...new Set(values)]

/** Whose version it is, and apart from that, what was measured. */
export function RacePick({ view: { races, race, point, workload, show } }: { view: RaceView }) {
  if (race === undefined) return null
  const now = headline(race, point, workload)
  const button = (name: string, on: boolean, pick: () => void) => (
    <button key={name} type="button" aria-pressed={on} onClick={pick}>
      {name}
    </button>
  )
  return (
    <div className="stage-tools runs-pick race-pick">
      <div role="group" aria-label="Implementation">
        {unique(races.map(({ by }) => by)).map((by) =>
          button(by, by === race.by, () => {
            show(by, race.label)
          }),
        )}
      </div>
      <div role="group" aria-label="What was measured">
        {races
          .filter(({ by }) => by === race.by)
          .map((item) =>
            button(item.label, item === race, () => {
              show(race.by, item.label)
            }),
          )}
      </div>
      {now === null ? null : (
        <p>
          {now.of} <b>{now.value}</b> {now.means}
        </p>
      )}
    </div>
  )
}

/** StarkWare's code where it was measured too, by its name and version. */
const sideOf = (race: Race) =>
  race.baseline?.full.replace(/( with .*)?, from crates\.io$/, "") ?? rival(race) ?? ""
const factsOf = (race: Race, one: boolean) => `${better(race, one)}. ${race.on}.`
const Alone = ({ race }: { race: Race }) =>
  race.alone === undefined ? null : <strong>{race.alone.replace(/ was recorded\.$/, "")}</strong>

const Key = ({ kind, name, value }: { kind: string; name: string; value?: string }) => (
  <span data-kind={kind}>
    {name} {value === undefined ? null : <b>{value}</b>}
  </span>
)

/** One run over many workloads: a point for each, and the two sides as two clouds. */
function Snapshot({ race, view: { point, setPoint } }: { race: Race; view: RaceView }) {
  const { ours = [], theirs = [] } = race.runs[0] ?? {}
  const name = rival(race) ?? ""
  const other = race.baseline === undefined ? "peer" : "original"
  const value = (side: readonly (Spread | null)[]) => inUnit(race, side[point]?.[0] ?? 0)
  return (
    <RacePlot
      title={race.title}
      facts={factsOf(race, false)}
      legend={
        <>
          <Key kind="now" name={`${race.by}, this ${race.each}`} value={value(ours)} />
          <Key kind={other} name={sideOf(race)} value={value(theirs)} />
          <Key kind="reach" name="Middle half" />
          <Alone race={race} />
        </>
      }
      lines={[
        { key: race.by, kind: "now", values: ours },
        { key: name, kind: other, values: theirs },
      ]}
      marks={[]}
      point={point}
      onPoint={setPoint}
      nameOf={(index) => race.workloads[index] ?? ""}
      tick={(value) => value.toLocaleString("en-GB")}
      joined={false}
    />
  )
}

/** Every run so far: all workloads on one scale, or one of them in its own unit with every sample. */
function Line({ view, race }: { view: RaceView; race: Race }) {
  const { races, point, setPoint, workload, setWorkload, samples } = view
  const [near, setNear] = useState<number | null>(null)
  const { runs, workloads } = race
  const run = runs[point]
  if (run === undefined) return null
  const name = rival(race) ?? ""
  const other = race.baseline === undefined ? "peer" : "original"
  const own = (value: number) => inUnit(race, value)
  const all = (value: number) => read(race, value)
  /** The same scale for both implementations, where they stand beside the same baseline. */
  const shared = races.filter(
    (item) =>
      item.snapshot !== true &&
      item.label === race.label &&
      item.baseline?.full === race.baseline?.full &&
      item.workloads.join() === workloads.join(),
  )
  const one = workload === null ? undefined : runs.map(({ ours }) => ours[workload] ?? null)
  const rivals = runs.map((item) =>
    workload === null ? others(race, item) : (item.theirs?.[workload] ?? null),
  )
  const ours = one ?? runs.map((item) => overall(race, item))
  const now = ours[point]
  const then = rivals[point]
  const unit = workload === null ? all : own
  const sides = workload === null ? null : samples?.[point]?.[workload]
  const lines: PlotLine[] = [
    { key: race.by, kind: "now", values: ours },
    ...(run.theirs === undefined ? [] : [{ key: name, kind: other, values: rivals } as const]),
    ...(workload === null
      ? workloads.map((item, at) => ({
          key: item,
          kind: "each" as const,
          values: runs.map((each) => {
            const value = onScale(race, each, at)
            return value === null ? null : [value]
          }),
          hot: at === near,
        }))
      : []),
  ]
  const spread = now === null || now === undefined || now.length < 2 ? undefined : range(now, unit)
  return (
    <RacePlot
      title={workload === null ? race.title : `${workloads[workload] ?? ""}, ${measure(race)}`}
      facts={factsOf(race, workload !== null)}
      legend={
        <>
          {now === null || now === undefined ? null : (
            <Key kind="now" name={race.by} value={unit(now[0] ?? 0)} />
          )}
          {spread === undefined ? null : (
            <Key
              kind="spread"
              name={workload === null && race.lead !== true ? "Lowest to highest" : "Spread"}
              value={spread}
            />
          )}
          {then === null || then === undefined ? null : (
            <Key
              kind={other}
              name={sideOf(race)}
              {...(workload === null && race.scale !== "plain"
                ? {}
                : { value: unit(then[0] ?? 0) })}
            />
          )}
          {sides === null || sides === undefined ? null : <Key kind="sample" name="Each sample" />}
          <Alone race={race} />
        </>
      }
      lines={lines}
      marks={
        workload === null
          ? [
              {
                kind: "now",
                values: workloads
                  .map((_, at) => onScale(race, run, at))
                  .filter((value) => value !== null),
              },
            ]
          : (sides ?? []).map((values, side) => ({
              kind: side === 0 ? ("now" as const) : ("original" as const),
              values,
            }))
      }
      point={point}
      onPoint={setPoint}
      nameOf={(at) => dated(runs[at]?.at ?? "")}
      tick={(value) =>
        workload === null && race.scale === "share"
          ? `${String(value)}%`
          : value.toLocaleString("en-GB")
      }
      top={Math.max(
        ...shared.flatMap((item) =>
          item.runs.map((each) =>
            workload === null
              ? highOf(overall(item, each))
              : Math.max(
                  highOf(each.ours[workload] ?? [0]),
                  highOf(each.theirs?.[workload] ?? [0]),
                ),
          ),
        ),
      )}
      ring={(at) => runs[at]?.repeat === true}
      beside={
        <ul className="race-names" aria-label={`Each ${race.each}`}>
          {[null, ...workloads.keys()].map((at) => {
            const value =
              at === null
                ? race.lead === true
                  ? null
                  : (overall(race, run)[0] ?? null)
                : onScale(race, run, at)
            return (
              <li key={at ?? "all"}>
                <button
                  type="button"
                  aria-pressed={at === workload}
                  onClick={() => {
                    setWorkload(at)
                  }}
                  onPointerEnter={() => {
                    setNear(at)
                  }}
                  onPointerLeave={() => {
                    setNear(null)
                  }}
                >
                  {at === null ? race.all : workloads[at]}
                  <b>{value === null ? "" : all(value)}</b>
                </button>
              </li>
            )
          })}
        </ul>
      }
    />
  )
}

export function RaceChart({ view }: { view: RaceView }) {
  const { race } = view
  if (race === undefined) return null
  return race.snapshot === true ? (
    <Snapshot view={view} race={race} />
  ) : (
    <Line view={view} race={race} />
  )
}

const Ratio = ({ race, times }: { race: Race; times: Spread | undefined }) => {
  const ratio = against(race, times)
  return ratio === null ? null : (
    <span className="change" data-clear={ratio.clear ? "" : undefined}>
      <b>{ratio.value}</b> <small>{ratio.interval}</small>
    </span>
  )
}

/** A single run has its workloads in the place of a list of runs. */
function Workloads({ race, view: { point, setPoint } }: { race: Race; view: RaceView }) {
  const { ours = [], theirs = [], times = [] } = race.runs[0] ?? {}
  const unit = (value: number) => inUnit(race, value)
  const cells = (side: Spread | null | undefined, label: string) =>
    side === null || side === undefined
      ? [<td key="middle">Not recorded</td>, <td key="spread" />]
      : [
          <td key="middle" data-label={label}>
            {unit(side[0] ?? 0)}
          </td>,
          <td key="spread">{side.length > 1 ? range(side, unit) : ""}</td>,
        ]
  return (
    <table>
      <thead>
        <tr>
          {[
            `Each ${race.each}`,
            race.by,
            "Middle half",
            race.baseline?.name ?? race.peer ?? "",
            "Its middle half",
            againstHead(race),
          ].map((head) => (
            <th key={head} scope="col">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {race.workloads.map((name, index) => (
          <tr
            key={name}
            data-chosen={index === point ? "" : undefined}
            onClick={() => {
              setPoint(index)
            }}
          >
            <td>
              <button type="button" aria-pressed={index === point}>
                {name}
              </button>
            </td>
            {cells(ours[index], race.by)}
            {cells(theirs[index], race.baseline?.name ?? race.peer ?? "")}
            <td>
              <Ratio race={race} times={times[index]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Every run, oldest first: the middle, its spread and the other side. */
export function RaceTable({ view }: { view: RaceView }) {
  const { races, race, point, setPoint, workload } = view
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // A long list keeps the chosen run in sight. It moves by itself, never the page.
    const box = boxRef.current
    const row = box?.querySelector<HTMLElement>("[data-chosen]")
    if (box === null || row === null || row === undefined) return
    const head = box.querySelector("thead")?.getBoundingClientRect().height ?? 0
    const top = row.offsetTop - head
    const bottom = row.offsetTop + row.offsetHeight - box.clientHeight
    if (box.scrollTop > top) box.scrollTop = top
    else if (box.scrollTop < bottom) box.scrollTop = bottom
  }, [point, race])
  if (race === undefined) return null
  const one = workload !== null
  /** The longest list of the station sets the height, so the chart stays still. */
  const most = Math.min(
    6,
    Math.max(...races.map(({ runs, snapshot }) => (snapshot === true ? 0 : runs.length))),
  )
  const name = race.baseline?.name ?? race.peer
  const heads = one
    ? [race.by, "Spread", name ?? "Baseline", name === undefined ? "" : againstHead(race)]
    : ["Middle", race.lead === true ? "Spread" : "Range", versusHead(race)]
  return (
    <div
      ref={boxRef}
      className="runs race-runs"
      data-one={one ? "" : undefined}
      data-single={race.snapshot === true ? "" : undefined}
      style={{ "--rows": most } as CSSProperties}
    >
      {race.snapshot === true ? (
        <Workloads view={view} race={race} />
      ) : (
        <table>
          <thead>
            <tr>
              {["What changed", "By", "Committed, UTC", ...heads].map((head) => (
                <th key={head} scope="col">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {race.runs.map((run, index) => {
              const all = overall(race, run)
              const ours = one ? run.ours[workload] : all
              const unit = (value: number) => (one ? inUnit(race, value) : read(race, value))
              const theirs = one ? run.theirs?.[workload] : undefined
              const on = index === point
              return (
                // The button in the first cell is the way in for the keyboard, and its click ends up here.
                <tr
                  key={`${String(index)} ${run.source}`}
                  data-chosen={on ? "" : undefined}
                  onClick={() => {
                    setPoint(index)
                  }}
                >
                  <td>
                    <button type="button" aria-pressed={on} title={run.name}>
                      {run.name}
                    </button>
                  </td>
                  <td>
                    {run.by.map((login) => (
                      <a key={login} href={`https://github.com/${login}`}>
                        @{login}
                      </a>
                    ))}
                  </td>
                  <td>{dated(run.at)}</td>
                  <td>{ours === null || ours === undefined ? "None" : unit(ours[0] ?? 0)}</td>
                  <td>
                    {ours === null || ours === undefined || ours.length < 2
                      ? ""
                      : range(ours, unit)}
                  </td>
                  {one ? (
                    <>
                      <td data-label={name}>
                        {theirs === undefined ? "Not recorded" : unit(theirs[0] ?? 0)}
                      </td>
                      <td>
                        <Ratio race={race} times={run.times?.[workload]} />
                      </td>
                    </>
                  ) : (
                    <td>{verdict(race, run)}</td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** The chosen run in words, then what the clock covers and its limits. */
export function RaceNote({ view: { races, race, point } }: { view: RaceView }) {
  return (
    <div className="run-note race-note" aria-live="polite">
      {/* They share one place, so the longest sets its height and nothing moves. */}
      {races.flatMap((item) =>
        item.runs.map((run, index) => (
          <div
            key={`${item.id} ${String(index)}`}
            data-shown={(item === race && (index === point || item.snapshot === true)) || undefined}
          >
            <h3>{run.name}</h3>
            <p>
              {[
                run.words,
                run.repeat === true ? "Its point is a ring." : "",
                item.clock,
                item.note,
                item.snapshot === true ? "Only one run so far." : "",
              ]
                .filter(Boolean)
                .join(" ")}{" "}
              {run.commit === undefined ? null : (
                <a href={`https://github.com/teddyjfpender/cairo-vm-c/commit/${run.commit}`}>
                  Commit {run.commit.slice(0, 7)} ↗
                </a>
              )}{" "}
              <a href={run.source}>Result ↗</a>
            </p>
          </div>
        )),
      )}
    </div>
  )
}
