"use client"
import { lineStyle } from "./line"
import { Network } from "./network"
import { useState, useSyncExternalStore } from "react"
import { OPEN_STATION } from "@/data/stack"
import type { Crew } from "@/lib/crew"
import { nextStop, station, stationBrief, waysIn } from "@/lib/station"
import type { MapSpec } from "./map-spec"

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update)
  return () => {
    window.removeEventListener("hashchange", update)
  }
}
export function Atlas({ map, crew }: { map: MapSpec; crew: Crew | null }) {
  const { manifest, start } = map
  const key = useSyncExternalStore(
    subscribe,
    () => {
      const id = window.location.hash.slice(1)
      return Object.hasOwn(manifest.nodes, id) ? id : start
    },
    () => start,
  )
  const { name, status, repo, role, metric, task, input, output, implementations } = station(key)
  const [paused, setPaused] = useState(false)
  const track = manifest.tracks.find((item) => item.steps.includes(key))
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
          {manifest.tracks.map((line) => (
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
        <Network map={map} active={key} />
        <p>
          Choose a station or use the arrow keys. Lines show proposed routes, and the animation
          shows direction only.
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
              {input}
            </div>
            →
            <div>
              <small>Output</small>
              {output}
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
          {implementations.length > 0 ? (
            <div className="crew">
              <small>Implementations</small>
              {implementations.map((item) => (
                <a key={item.name} href={item.href}>
                  {item.name} ↗
                </a>
              ))}
            </div>
          ) : repo === "" ? (
            <p>Public source link pending</p>
          ) : (
            <a href={"https://github.com/" + repo}>Source ↗</a>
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
