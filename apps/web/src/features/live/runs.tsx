"use client"

import type { CSSProperties } from "react"

import type { Change as Range } from "@/lib/stack-manifest"
import { History } from "./history"
import { bestOf, clear, counts, describe, signed, statusOf, valueAt } from "./runs-data"
import type { Runs } from "./use-runs"

const when = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
})

/** The day stays whole, so a narrow cell can only put the time below it. */
const recorded = (at: string) => when.format(Date.parse(`${at}Z`)).replace(" ", "\u00a0")

/** A paired change with its interval. It is bold only where the interval leaves out zero. */
export function Change({ percent }: { percent: Range }) {
  const { value, low, high } = percent
  return (
    <span className="change" data-clear={clear(percent) ? "" : undefined}>
      <b>{signed(value)}%</b> <small>{`${signed(low)} to ${signed(high)}`}</small>
    </span>
  )
}

/** The runs of one class of hardware through time, with the best of them and a way to the others. */
export function RunsChart({ runs: { all, shown, series, point, setPoint, show } }: { runs: Runs }) {
  const { rounds = [], history } = series
  const best = bestOf(series)
  if (history === undefined) return null
  return (
    <>
      <div className="stage-tools runs-pick">
        {all.map(({ label }, index) => (
          <button
            key={label}
            type="button"
            aria-pressed={index === shown}
            onClick={() => {
              show(index)
            }}
          >
            {label}
          </button>
        ))}
        <p>
          Best so far{best.run?.diagnostic === true ? ", diagnostic" : ""}{" "}
          <b>{`${best.value.toFixed(2)} ${history.unit}`}</b>
        </p>
      </div>
      <History
        key={shown}
        history={history}
        point={point}
        onPoint={setPoint}
        hollow={(index) => {
          const run = rounds[index]
          return run !== undefined && !counts(run)
        }}
      />
    </>
  )
}

/** The chosen run in words. They share one place, so the longest sets its height and nothing moves. */
export function RunNote({ runs: { all, shown, point } }: { runs: Runs }) {
  return (
    <div className="run-note" aria-live="polite">
      {all.flatMap(({ rounds = [], history }, series) =>
        rounds.map((run, index) => (
          <div key={run.name} data-shown={(series === shown && index === point) || undefined}>
            <h3>{run.name}</h3>
            <p>{describe(run, history?.samples?.values[index]?.length ?? 0)}</p>
          </div>
        )),
      )}
    </div>
  )
}

/** Every run, oldest first as on the chart above it. Choosing a row chooses its point. */
export function RunsTable({ runs: { all, series, point, setPoint } }: { runs: Runs }) {
  const { rounds = [] } = series
  const most = Math.max(...all.map((item) => item.rounds?.length ?? 0))
  return (
    <div className="runs" style={{ "--rows": most } as CSSProperties}>
      <table>
        <thead>
          <tr>
            <th scope="col">What changed</th>
            <th scope="col">By</th>
            <th scope="col">Recorded, UTC</th>
            <th scope="col">Mean</th>
            <th
              scope="col"
              title="Against the best verified run before it on the same hardware, paired over the same blocks, with its 95% interval"
            >
              Against the best, 95% interval
            </th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rounds.map((run, index) => (
            // The button in the first cell is the way in for the keyboard, and its click ends up here.
            <tr
              key={run.name}
              data-chosen={index === point ? "" : undefined}
              onClick={() => {
                setPoint(index)
              }}
            >
              <td>
                <button type="button" aria-pressed={index === point}>
                  {run.name}
                </button>
              </td>
              <td>
                {run.by?.map((login) => (
                  <a key={login} href={`https://github.com/${login}`}>
                    @{login}
                  </a>
                ))}
              </td>
              <td>{run.at === undefined ? "" : recorded(run.at)}</td>
              <td>{`${valueAt(series, index).toFixed(2)} s`}</td>
              <td>
                {run.versus === undefined ? "First run" : <Change percent={run.versus.percent} />}
              </td>
              <td data-hollow={counts(run) ? undefined : ""}>{statusOf(run)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
