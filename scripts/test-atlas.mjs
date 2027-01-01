import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const manifest = JSON.parse(
  readFileSync(new URL("../apps/web/public/starknet.json", import.meta.url), "utf8"),
)
test("Every station has one track, a complete brief and an interface", () => {
  const stations = manifest.tracks.flatMap((track) => track.steps)
  assert.deepEqual(stations.toSorted(), Object.keys(manifest.nodes).toSorted())
  assert.deepEqual(stations.toSorted(), Object.keys(manifest.interfaces).toSorted())
  for (const id of stations) {
    assert.match(id, /^[a-z0-9-]+$/)
    const [name, status, repo, role, metric, task] = manifest.nodes[id]
    const { input, output } = manifest.interfaces[id]
    for (const label of [name, status, role, metric, task, input, output])
      assert.ok(label.trim().length > 0, id)
    if (repo) assert.match(repo, /^[\w-]+\/[\w.-]+(?:\/[\w.-]+)*$/)
  }
})
test("The primary benchmark excludes other programmes", () => {
  assert.deepEqual(manifest.tracks[0].steps, [
    "jezero",
    "node",
    "executor",
    "snos",
    "cairo",
    "verify",
  ])
})
test("Every line has its own colour, defined in the stylesheet", () => {
  const css = readFileSync(
    new URL("../apps/web/src/app/starknet/stack.css", import.meta.url),
    "utf8",
  )
  const colors = manifest.tracks.map((track) => track.color)
  assert.equal(new Set(colors).size, colors.length)
  for (const color of colors) assert.ok(css.includes(color.slice(4, -1) + ":"), color)
})
