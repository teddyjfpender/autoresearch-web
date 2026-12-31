"use client"
import { useSyncExternalStore } from "react"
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
  const brief = [
    name,
    role,
    metric,
    task,
    stack.objective,
    "Pin commits, inputs and hardware. Attach commands, raw timings, correctness checks and an independent rerun.",
    repo !== "" && "https://github.com/" + repo,
  ]
    .filter(Boolean)
    .join("\n\n")
  return (
    <div className="console">
      <div className="lines">
        <small>Reference architecture / Select a station</small>
        {stack.tracks.map(({ name: track, color, steps }, index) => (
          <div key={track} style={{ color }}>
            <strong>{track}</strong>
            <div className={index === 0 || index === 3 ? "chain" : "stations"}>
              {steps.map((id) => (
                <a key={id} href={"#" + id} aria-current={key === id ? "true" : undefined}>
                  {stack.nodes[id as Key][0]}
                </a>
              ))}
            </div>
          </div>
        ))}
        <p>
          Lines show intended handoffs. Separate stations are alternatives or independent checks.
          Integration is unverified.
        </p>
      </div>
      <aside aria-live="polite">
        <small>{status}</small>
        <h2>{name}</h2>
        <p>{role}</p>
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
      </aside>
    </div>
  )
}
