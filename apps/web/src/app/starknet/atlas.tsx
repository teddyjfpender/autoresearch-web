"use client"
import { lineStyle } from "./line"
import { Network } from "./network"
import { useState, useSyncExternalStore } from "react"
import stack from "../../../public/starknet.json"

type Key = keyof typeof stack.nodes
function subscribe(update: () => void) {
  window.addEventListener("hashchange", update)
  return () => {
    window.removeEventListener("hashchange", update)
  }
}
function selected(): Key {
  const id = window.location.hash.slice(1)
  return Object.hasOwn(stack.nodes, id) ? (id as Key) : "cairo"
}
function initial(): Key {
  return "cairo"
}
export function Atlas() {
  const key = useSyncExternalStore(subscribe, selected, initial)
  const [name, status, repo = "", role, metric, task] = stack.nodes[key]
  const [paused, setPaused] = useState(false)
  const track = stack.tracks.find((item) => item.steps.includes(key))
  const io = stack.interfaces[key]
  const brief = [
    name,
    role,
    io.input + " → " + io.output,
    metric,
    task,
    stack.objective,
    "Pin commits, inputs and hardware. Attach commands, raw timings, correctness checks and an independent rerun.",
    repo !== "" && "https://github.com/" + repo,
  ]
    .filter(Boolean)
    .join("\n\n")
  return (
    <div className="console" data-paused={paused}>
      <div className="map">
        <div className="tools">
          <small>01 / System map</small>
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => {
              setPaused(!paused)
            }}
          >
            {paused ? "▶ Resume" : "Ⅱ Pause"} flow
          </button>
        </div>
        <div className="legend">
          {stack.tracks.map((line) => (
            <a
              data-current={line.steps.includes(key)}
              key={line.name}
              style={lineStyle(line.color)}
              href={"#" + String(line.steps[0])}
            >
              {line.name}
            </a>
          ))}
        </div>
        <Network active={key} />
        <p>
          Choose a station or use the arrow keys. Solid lines show proposed routes, dashed lines
          show related checks. Animation illustrates direction only.
        </p>
      </div>
      <aside aria-live="polite">
        <div key={key} className="readout">
          <div style={lineStyle(track?.color)} className="channel">
            {track?.name}
          </div>
          <small>{status}</small>
          <h2>{name}</h2>
          <p>{role}</p>
          <div className="io">
            <div>
              <small>Input</small>
              {io.input}
            </div>
            →
            <div>
              <small>Output</small>
              {io.output}
            </div>
          </div>
          <small>Local metric</small>
          <h3>{metric}</h3>
          <small>Experiment</small>
          <p>{task}</p>
          <a
            download={key + ".txt"}
            href={"data:text/plain;charset=utf-8," + encodeURIComponent(brief)}
          >
            Download brief ↓
          </a>
          {repo !== "" ? (
            <a href={"https://github.com/" + repo}>Source ↗</a>
          ) : (
            <p>Public source link pending</p>
          )}
        </div>
      </aside>
    </div>
  )
}
