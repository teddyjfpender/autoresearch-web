"use client"
import { lineStyle } from "./line"
import { Network } from "./network"
import { useState, useSyncExternalStore } from "react"
import { OPEN_STATION } from "@/data/stack"
import type { Crew } from "@/lib/crew"
import { nextStop, stationBrief, waysIn } from "@/lib/station"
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
export function Atlas({ crew }: { crew: Crew | null }) {
  const key = useSyncExternalStore(subscribe, selected, initial)
  const [name, status, repo = "", role, metric, task] = stack.nodes[key]
  const [paused, setPaused] = useState(false)
  const track = stack.tracks.find((item) => item.steps.includes(key))
  const io = stack.interfaces[key]
  const ways = waysIn(key)
  const next = nextStop(key)
  const people = crew?.[key] ?? []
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
          {key === OPEN_STATION ? (
            <a className="act" href="https://autoresearch.fun/missions/stwo-ethereum">
              Enter the open mission ↗
            </a>
          ) : (
            ways.map((way, index) => (
              <a key={way.id} className={index === 0 ? "act" : undefined} href={way.href}>
                {way.label}
                {index === 0 ? " ↗" : ""}
              </a>
            ))
          )}
          <a
            download={key + ".txt"}
            href={"data:text/plain;charset=utf-8," + encodeURIComponent(stationBrief(key))}
          >
            Download brief ↓
          </a>
          {repo !== "" ? (
            <a href={"https://github.com/" + repo}>Source ↗</a>
          ) : (
            <p>Public source link pending</p>
          )}
          {people.length === 0 ? null : (
            <div className="crew">
              <small>On this stop</small>
              {people.map((person) => (
                <a key={person.login} href={person.url}>
                  @{person.login}
                </a>
              ))}
            </div>
          )}
          {next === null ? null : (
            <a className="next" href={"#" + next.id}>
              <small>Next stop</small>
              {next.name} →
            </a>
          )}
        </div>
      </aside>
    </div>
  )
}
