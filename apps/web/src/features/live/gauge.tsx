"use client"

import { useState } from "react"
import type { CSSProperties } from "react"

import type { Gauge, StationProgress } from "@/lib/stack-manifest"
import { changeOf, inUnit, rangeOf } from "./gauge-data"
import { RacePlot } from "./race-plot"
import "./runs.css"
import "./race.css"
import "./gauge.css"

const CHECKS = "Checks"
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
const dayOf = (at: string) => day.format(Date.parse(`${at}Z`)).replace(" ", "\u00A0")
const first = (gauge: Gauge | undefined) => (gauge?.runs.length ?? 1) - 1

/** Which side of the node is shown, which measurement of it, and which run. It starts on the newest. */
export function useGauges({ gauges = [], checks = [] }: StationProgress) {
  const [shown, setShown] = useState(0)
  const [point, setPoint] = useState(() => first(gauges[0]))
  const gauge = gauges[shown]
  return {
    gauges,
    checks,
    /** Nothing, where the checks are shown in the place of a chart. */
    gauge,
    point,
    setPoint,
    show: (next: number) => {
      setShown(next)
      setPoint(gauges[next] === undefined ? 0 : first(gauges[next]))
    },
  }
}
type View = ReturnType<typeof useGauges>

export function GaugePick({ view: { gauges, checks, gauge, show } }: { view: View }) {
  const groups = [...new Set(gauges.map(({ by }) => by))]
  const by = gauge?.by ?? CHECKS
  return (
    <div className="stage-tools runs-pick race-pick gauge-pick">
      <div role="group" aria-label="What matters">
        {[...groups, ...(checks.length > 0 ? [CHECKS] : [])].map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === by}
            onClick={() => {
              if (name === by) return
              const next = gauges.findIndex((item) => item.by === name)
              show(next === -1 ? gauges.length : next)
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {gauge === undefined ? null : (
        <div role="group" aria-label="What was measured">
          {gauges.map((item, index) =>
            item.by === by ? (
              <button
                key={item.id}
                type="button"
                aria-pressed={item === gauge}
                onClick={() => {
                  show(index)
                }}
              >
                {item.label}
              </button>
            ) : null,
          )}
        </div>
      )}
    </div>
  )
}

/** One measurement over its runs, with the spread of each and every sample that was kept. */
export function GaugeChart({ view: { gauge, point, setPoint } }: { view: View }) {
  const run = gauge?.runs[point]
  if (gauge === undefined || run === undefined) return null
  const { runs, title, better, on, names = [] } = gauge
  const dates = new Set(runs.map(({ at }) => dayOf(at)))
  const beside = runs.map((item) => item.beside ?? null)
  const spread = rangeOf(run.value)
  return (
    <RacePlot
      title={title}
      facts={`${better === "higher" ? "Higher" : "Lower"} is better. ${on}.`}
      legend={
        <>
          <span data-kind="now">
            {names[0] ?? run.name} <b>{inUnit(gauge, run.value[0])}</b>
          </span>
          {run.beside === undefined ? null : (
            <span data-kind="peer">
              {names[1]} <b>{inUnit(gauge, run.beside[0])}</b>
            </span>
          )}
          {spread === "" ? null : (
            <span data-kind="spread">
              Range <b>{spread}</b>
            </span>
          )}
          {run.samples === undefined ? null : <span data-kind="sample">Each run</span>}
        </>
      }
      lines={[
        { key: names[0] ?? title, kind: "now", values: runs.map(({ value }) => value) },
        ...(beside.some((value) => value !== null)
          ? [{ key: names[1] ?? "", kind: "peer" as const, values: beside }]
          : []),
      ]}
      marks={[{ kind: "now", values: run.samples ?? [] }]}
      point={point}
      onPoint={setPoint}
      nameOf={(at) => {
        const item = runs[at]
        if (item === undefined) return ""
        return dates.size === 1 || runs.length < 4 ? item.name : dayOf(item.at)
      }}
      tick={(value) => value.toLocaleString("en-GB")}
      ring={(at) => runs[at]?.state === "Not merged"}
    />
  )
}

/** Every run of the chosen measurement, or every check that was made. */
export function GaugeTable({ view }: { view: View }) {
  const { gauges, checks, gauge, point, setPoint } = view
  const rows = Math.max(...gauges.map(({ runs }) => runs.length))
  const heads =
    gauge === undefined
      ? ["Check", "Recorded", "Size", "Result"]
      : ["What changed", "Recorded", "Value", "Range", "Against before", "Status"]
  return (
    <div
      className="runs race-runs gauge-runs"
      data-checks={gauge === undefined ? "" : undefined}
      style={{ "--rows": gauge === undefined ? checks.length : rows } as CSSProperties}
    >
      <table>
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(gauge?.runs ?? checks).map((row, index) => (
            <tr
              key={row.name}
              data-chosen={index === point ? "" : undefined}
              onClick={() => {
                setPoint(index)
              }}
            >
              <td>
                <button type="button" aria-pressed={index === point}>
                  {row.name}
                </button>
              </td>
              <td>{row.at === "" ? "" : dayOf(row.at)}</td>
              {gauge !== undefined && "value" in row ? (
                <>
                  <td>{inUnit(gauge, row.value[0])}</td>
                  <td>{rangeOf(row.value)}</td>
                  <td>{changeOf(row)}</td>
                  <td>{row.state}</td>
                </>
              ) : "result" in row ? (
                <>
                  <td>{row.size}</td>
                  <td>
                    <b>{row.result}</b>
                  </td>
                </>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The chosen run or check in words, then how it was measured. */
export function GaugeNote({ view: { gauges, checks, gauge, point } }: { view: View }) {
  const notes = [
    ...gauges.flatMap((item) =>
      item.runs.map((run, index) => ({
        key: `${item.id} ${run.name}`,
        name: run.name,
        words: `${run.words} ${item.note}`,
        shown: item === gauge && index === point,
      })),
    ),
    ...checks.map(({ name, words }, index) => ({
      key: name,
      name,
      words,
      shown: gauge === undefined && index === point,
    })),
  ]
  return (
    <div className="run-note race-note" aria-live="polite">
      {/* They share one place, so the longest sets its height and nothing moves. */}
      {notes.map(({ key, name, words, shown }) => (
        <div key={key} data-shown={shown || undefined}>
          <h3>{name}</h3>
          <p>{words}</p>
        </div>
      ))}
    </div>
  )
}
