"use client"

import type { CSSProperties } from "react"

import { formatClock, formatDay } from "@/lib/dates"
import type { Change as Range } from "@/lib/stack-manifest"
import { History } from "./history"
import {
  bestOf,
  clear,
  codeChange,
  counts,
  describe,
  describeGas,
  share,
  signed,
  statusOf,
  valueAt,
} from "./runs-data"
import type { Run } from "./runs-data"
import type { Runs } from "./use-runs"

/** The day stays whole, so a narrow cell can only put the time below it. */
const recorded = (at: string) =>
  `${formatDay(`${at}Z`).replace(" ", "\u00a0")}, ${formatClock(`${at}Z`)}`

/** A paired change with its interval. It is bold only where the interval leaves out zero. */
export function Change({ percent }: { percent: Range }) {
  const { value, low, high } = percent
  return (
    <span className="change" data-clear={clear(percent) ? "" : undefined}>
      <b>{signed(value)}%</b> <small>{`${signed(low)} to ${signed(high)}`}</small>
    </span>
  )
}

/** Gas is exact, so any change is a real one. Bold is for a change, in either direction. */
function GasChange({ versus, retooled }: NonNullable<Run["gas"]>) {
  if (retooled !== undefined)
    return (
      <span className="change">
        Tools, not code <small>{share(retooled.percent)}</small>
      </span>
    )
  if (versus === undefined) return "First run"
  const { percent, cheaper, dearer } = versus
  if (cheaper + dearer === 0) return "No change"
  const sides = [
    cheaper > 0 ? `${cheaper.toLocaleString("en-GB")} cheaper` : "",
    dearer > 0 ? `${dearer.toLocaleString("en-GB")} dearer` : "",
  ]
  return (
    <span className="change" data-clear="">
      <b>{share(percent)}</b> <small>{sides.filter((side) => side !== "").join(", ")}</small>
    </span>
  )
}

/** The runs of one class of hardware through time, with the best of them and a way to the others. */
export function RunsChart({ runs: { all, shown, series, point, setPoint, show } }: { runs: Runs }) {
  const { rounds = [], history } = series
  const best = bestOf(series)
  if (history === undefined) return null
  const changed = codeChange(series)
  return (
    <>
      <div className="stage-tools runs-pick">
        {all.length > 6 ? (
          <select
            aria-label="Benchmark group"
            value={shown}
            onChange={(event) => {
              show(Number(event.target.value))
            }}
          >
            {all.map(({ id, label }, index) => (
              <option key={id ?? label} value={index}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          all.map(({ label }, index) => (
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
          ))
        )}
        <p>
          {history.each === undefined
            ? `Best so far${best.run?.diagnostic === true ? ", diagnostic" : ""}`
            : history.tools === undefined
              ? `Now, per ${history.each}`
              : "Against the baseline, on the same tools"}{" "}
          <b>
            {history.each === undefined
              ? `${best.value.toFixed(2)} ${history.unit}`
              : history.tools === undefined
                ? `${valueAt(series, rounds.length - 1).toFixed(history.decimals)} ${history.unit}`
                : changed === 0
                  ? "No change"
                  : `${share(changed)} gas`}
          </b>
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
      {all.flatMap(({ id = "", rounds = [], history }, series) =>
        rounds.map((run, index) => (
          <div
            key={`${id} ${run.name}`}
            data-shown={(series === shown && index === point) || undefined}
          >
            <h3>{run.name}</h3>
            <p>
              {run.gas === undefined
                ? describe(run, history?.samples?.values[index]?.length ?? 0)
                : describeGas(run, history)}
            </p>
          </div>
        )),
      )}
    </div>
  )
}

/** Every run, oldest first as on the chart above it. Choosing a row chooses its point. */
export function RunsTable({ runs: { all, series, point, setPoint } }: { runs: Runs }) {
  const { rounds = [], history } = series
  const gas = history?.each !== undefined
  const read = (value: number) => value.toFixed(history?.decimals)
  const most = Math.max(...all.map((item) => item.rounds?.length ?? 0))
  return (
    <div
      className="runs"
      data-gas={gas ? "" : undefined}
      data-long={most > 8 ? "" : undefined}
      style={{ "--rows": most } as CSSProperties}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">What changed</th>
            <th scope="col">By</th>
            <th scope="col">Recorded, UTC</th>
            <th scope="col">Mean</th>
            {gas ? (
              <>
                <th scope="col">Median</th>
                <th scope="col" title={`95 of 100 ${history.each ?? ""}s cost this or less`}>
                  95th pct.
                </th>
                <th scope="col">Against {history.against}</th>
              </>
            ) : (
              <>
                <th
                  scope="col"
                  title="Against the best verified run before it on the same hardware, paired over the same blocks, with its 95% interval"
                >
                  Against the best, 95% interval
                </th>
                <th scope="col">Status</th>
              </>
            )}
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
              <td>
                {index === 0 && history?.start !== undefined
                  ? "Starting point"
                  : run.at === undefined
                    ? ""
                    : recorded(run.at)}
              </td>
              {run.gas === undefined ? (
                <>
                  <td>{`${valueAt(series, index).toFixed(2)} s`}</td>
                  <td>
                    {run.versus === undefined ? (
                      "First run"
                    ) : (
                      <Change percent={run.versus.percent} />
                    )}
                  </td>
                  <td data-hollow={counts(run) ? undefined : ""}>{statusOf(run)}</td>
                </>
              ) : (
                <>
                  <td>{read(valueAt(series, index))}</td>
                  <td data-label="Median">{read(run.gas.median)}</td>
                  <td data-label="95th pct.">{read(run.gas.p95)}</td>
                  <td>
                    <GasChange {...run.gas} />
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
