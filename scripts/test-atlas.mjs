import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import { runInNewContext } from "node:vm"
import { gunzipSync } from "node:zlib"

import { codeChange, describeGas, share } from "../apps/web/src/features/live/runs-data.ts"
import { meaningOf, readLean } from "../apps/web/src/features/proofs/lean.ts"
import { drawTex, sayTex } from "../apps/web/src/features/proofs/tex.ts"
import { themeInitScript } from "../packages/ui/src/lib/theme.ts"
import {
  atlasNote,
  clobRuns,
  ethereumRuns,
  mathRuns,
  nodeRuns,
  proofRuns,
} from "./import-starknet-runs.mjs"
import { samplesOf, stationRuns } from "./vm-runs.mjs"

const root = new URL("../apps/web/public/", import.meta.url)
const read = (name) => JSON.parse(readFileSync(new URL(name, root), "utf8"))
const manifest = read("starknet.json")
const games = read("games.json")
const maps = [manifest, games]
/** The repositories that the VM and Blockifier runs may name. */
const PUBLIC = new Set(["teddyjfpender/cairo-vm-c", "teddyjfpender/cairo-vm-blood"])
test("Every station is on a line, with a complete brief and an interface", () => {
  for (const manifest of maps) {
    const stations = manifest.tracks.flatMap((track) => track.steps)
    assert.deepEqual([...new Set(stations)].toSorted(), Object.keys(manifest.nodes).toSorted())
    assert.deepEqual(
      Object.keys(manifest.interfaces).toSorted(),
      Object.keys(manifest.nodes).toSorted(),
    )
    for (const id of stations) {
      assert.match(id, /^[a-z0-9-]+$/)
      const [name, status, repo, role, metric, task] = manifest.nodes[id]
      const { input, output } = manifest.interfaces[id]
      for (const label of [name, status, role, metric, task, input, output])
        assert.ok(label.trim().length > 0, id)
      if (repo) assert.match(repo, /^[\w-]+\/[\w.-]+(?:\/[\w.-]+)*$/)
    }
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
test("Every line has its own colour, defined in the tokens", () => {
  const css = readFileSync(new URL("../packages/ui/src/styles/tokens.css", import.meta.url), "utf8")
  for (const manifest of maps) {
    const colors = manifest.tracks.map((track) => track.color)
    assert.equal(new Set(colors).size, colors.length)
    for (const color of colors) assert.ok(css.includes(color.slice(4, -1) + ":"), color)
  }
})
test("No station is on two maps, because each is found by its id alone", () => {
  const ids = maps.flatMap((map) => Object.keys(map.nodes))
  assert.equal(new Set(ids).size, ids.length)
})
test("A phone's map has every station, far enough apart for a finger", () => {
  for (const [name, map] of [
    ["atlas/starknet-map", manifest],
    ["live/games-map", games],
  ]) {
    const text = readFileSync(new URL(`../src/features/${name}.ts`, root), "utf8")
    const [, drawn] = text.slice(text.indexOf("phone: {")).match(/positions: \{([^}]*)\}/)
    const stops = [...drawn.matchAll(/(\w+): \[(\d+), (\d+)\]/g)]
    assert.deepEqual(stops.map(([, id]) => id).toSorted(), Object.keys(map.nodes).toSorted())
    for (const [, id, x, y] of stops)
      for (const [, other, left, top] of stops)
        assert.ok(id === other || Math.hypot(x - left, y - top) >= 44, `${id} and ${other}`)
  }
})
test("No station takes an address that a page has", () => {
  for (const map of maps) assert.ok(!Object.hasOwn(map.nodes, "proofs"))
})
test("The runs on the Starknet map match their source, and none of them is a model", () => {
  const { rv64, cairo, clob, math, vm, executor, hairy, lean, node, ...others } = manifest.progress
  assert.ok(vm.races.length > 0 && executor.races.length > 0)
  assert.deepEqual(others, {})
  assert.ok(hairy.rounds.length > 0 && lean.note.length > 0)
  const kept = (id) => {
    const file = new URL(`../src/data/content/gas/${id}.json`, root)
    return JSON.parse(readFileSync(file, "utf8"))
  }
  assert.deepEqual(clob, clobRuns(kept("clob")))
  assert.deepEqual(math, mathRuns(kept("math")))
  for (const { rounds, history } of [clob, ...clob.more, math, ...math.more]) {
    assert.ok(rounds.every(({ gas }) => gas.median <= gas.p95))
    for (const row of history.points) assert.equal(row.length, history.names.length + 1)
  }
  const board = new URL("../src/data/content/stwo-ethereum/board.json", root)
  assert.deepEqual(rv64, ethereumRuns(JSON.parse(readFileSync(board, "utf8"))))
  for (const { rounds, history, note } of [rv64, ...rv64.more, cairo, clob, ...clob.more, math]) {
    assert.ok(note.length > 0 && history.title.length > 0)
    const times = history.points.map(([at]) => at)
    assert.deepEqual(times, times.toSorted())
    assert.deepEqual(
      rounds.map(({ at }) => at),
      times,
    )
    for (const [at, value] of history.points) assert.ok(Date.parse(`${at}Z`) > 0 && value > 0)
  }
  // Its pull requests are not in the station's own repository, so the page has to name theirs.
  assert.match(cairo.runs, /^[\w-]+\/[\w.-]+$/)
  assert.notEqual(cairo.runs, manifest.nodes.cairo[2])
  // The source also holds modelled versions, which are named v33 to v18 and have no dates.
  for (const { name } of cairo.rounds) assert.match(name, /^PR #\d+$/)
})
test("A proof station is measured by what is open, and says when it is finished", () => {
  const { finish, nodes, progress } = manifest
  assert.deepEqual(Object.keys(finish), ["hairy", "lean"])
  for (const [id, conditions] of Object.entries(finish)) {
    assert.match(nodes[id][4], /^Open proof obligations/)
    assert.match(conditions.join(" "), /Every obligation .* No sorry.* axioms/)
  }
  const file = new URL("../src/data/content/proof-gate/hairy.json", root)
  const kept = JSON.parse(readFileSync(file, "utf8"))
  assert.deepEqual(progress.hairy, proofRuns(kept))
  // They share a line only while they count the same programs.
  assert.equal(new Set(kept.runs.map(({ programs }) => programs)).size, 1)
  const { open, clean, programs } = kept.runs.at(-1)
  assert.equal(progress.hairy.note.includes("Not finished"), open > 0 || clean < programs * 2)
  const atlas = JSON.parse(gunzipSync(readFileSync(new URL("proofs/atlas.json.gz", root))))
  assert.deepEqual(progress.lean, atlasNote(atlas))
  const standard = new Set(["propext", "Classical.choice", "Quot.sound"])
  for (const { id, axioms } of atlas.nodes)
    for (const name of axioms) assert.ok(standard.has(name), `${id} rests on ${name}`)
})
test("The node's results match their kept copy, and say what was compared and what is merged", () => {
  const text = readFileSync(new URL("../src/data/content/node.json", root), "utf8")
  // Its repository is private: no links, pull requests, commits or addresses go out with the numbers.
  assert.doesNotMatch(text, /https?:|github|#\d|\b[0-9a-f]{8,40}\b|\d+\.\d+\.\d+\.\d+/)
  const { node } = manifest.progress
  assert.deepEqual(node, nodeRuns(JSON.parse(text)))
  assert.deepEqual(
    [...new Set(node.gauges.map(({ by }) => by))],
    ["Speed", "Latency", "Memory", "Storage", "Recovery"],
  )
  for (const { id, better, on, note, runs, names } of node.gauges) {
    assert.match(better, /^(higher|lower)$/, id)
    assert.ok(on.length > 0 && note.length > 0, id)
    const times = runs.map(({ at }) => at)
    assert.deepEqual(times, times.toSorted(), id)
    assert.equal(new Set(runs.map(({ name }) => name)).size, runs.length, id)
    for (const { value, beside, state, samples = [] } of runs) {
      const [middle, low = middle, high = middle] = value
      assert.ok(low <= middle && middle <= high, id)
      assert.ok(
        samples.every((sample) => sample >= low && sample <= high),
        id,
      )
      assert.equal(beside === undefined, names === undefined, id)
      assert.match(state, /^(Starting point|Same code|Merged|Not merged)$/, id)
    }
  }
  const results = new Set(node.checks.map(({ result }) => result))
  for (const result of ["Passed", "Lost", "Not tested"]) assert.ok(results.has(result), result)
})
test("The VM and Blockifier runs match their kept copy, and name their baseline and machine", () => {
  for (const id of ["vm", "executor"]) {
    const text = readFileSync(new URL(`../src/data/content/vm/${id}.json`, root), "utf8")
    const kept = JSON.parse(text)
    const station = manifest.progress[id]
    assert.deepEqual(station, stationRuns(id, kept))
    assert.deepEqual(read(station.samples.slice(1)), samplesOf(id, kept))
    assert.deepEqual(
      new Set(station.races.map((race) => race.by)),
      new Set(Object.keys(manifest.implementations[id])),
    )
    for (const race of station.races) {
      const { baseline, alone, peer, machine, build, workloads, runs } = race
      const name = `${id} ${race.id}`
      assert.ok(machine.length > 0 && build.length > 0 && race.clock.length > 0, name)
      if (baseline === undefined) assert.match(alone, /^No public baseline was recorded\.$/, name)
      else {
        assert.equal(peer, undefined, name)
        assert.match(
          baseline.full,
          /^(starkware-libs\/cairo-vm|StarkWare's Blockifier) \d+\.\d+\.\d+/,
        )
        assert.ok(baseline.full.includes(`${baseline.version}`), name)
      }
      assert.ok(race.snapshot !== true || runs.length === 1, name)
      const times = runs.map(({ at }) => at)
      assert.deepEqual(times, times.toSorted(), name)
      for (const run of runs) {
        assert.ok(run.source.startsWith("https://github.com/teddyjfpender/cairo-vm-c/"), name)
        for (const side of [run.ours, run.theirs, run.times].filter(Boolean)) {
          assert.equal(side.length, workloads.length, name)
          for (const spread of side.filter((item) => item?.length === 3))
            assert.ok(spread[1] <= spread[0] && spread[0] <= spread[2], name)
        }
        assert.equal(run.theirs !== undefined, baseline !== undefined || peer !== undefined, name)
      }
    }
    // Only public sources are named, and nothing about the machine that made the file.
    for (const held of [
      text,
      JSON.stringify(station),
      JSON.stringify(read(`starknet/${id}.json`)),
    ]) {
      assert.doesNotMatch(held, /\/Users\/|\/home\/|\b\d+\.\d+\.\d+\.\d+\b/i)
      for (const [, repo] of held.matchAll(/github\.com\/([\w.-]+\/[\w.-]+)/g))
        assert.ok(PUBLIC.has(repo), repo)
    }
  }
})
test("The math library is compared with its original code on the same tools", () => {
  const kept = readFileSync(new URL("../src/data/content/gas/math.json", root), "utf8")
  const [older, ...commits] = Object.entries(JSON.parse(kept))
  const { cohorts, pairs } = JSON.parse(
    readFileSync(new URL("../src/data/content/gas/math-cohorts.json", root), "utf8"),
  )
  const { math } = manifest.progress
  const first = commits[0][1]
  assert.notDeepEqual(older[1].versions, first.versions)
  for (const [key, entry] of commits) {
    assert.deepEqual(entry.versions, first.versions)
    const fixed = cohorts[key].groups.all
    assert.equal(fixed.tests, first.totals.tests)
    assert.ok(fixed.l2_gas <= entry.totals.l2_gas)
    assert.equal(cohorts[key].sha256, entry.sha256)
  }
  assert.equal(cohorts[commits[0][0]].groups.all.l2_gas, first.totals.l2_gas)
  for (const series of [math, ...math.more]) {
    const { rounds, history } = series
    const every = commits.map(([k]) => cohorts[k].groups[series.id]).filter(Boolean)
    // A commit has a row exactly when it moved one of these tests.
    const moved = ({ matched }) => matched.cheaper + matched.dearer > 0
    const stats = every.filter((r, i) => i === 0 || moved(r))
    assert.equal(rounds.length, stats.length)
    assert.equal(new Set(rounds.map(({ name }) => name)).size, rounds.length)
    assert.ok(every.every((r) => r.tests === every[0].tests))
    assert.equal(new Set(history.tools).size, 1)
    assert.equal(rounds[0].gas.versus, undefined)
    for (const [i, r] of stats.entries()) {
      assert.equal(history.points[i][1], Number((r.l2_gas / r.tests / 1e6).toFixed(6)))
      if (i > 0) assert.equal(rounds[i].gas.versus.of, r.tests)
    }
    const actual = (every.at(-1).l2_gas / every[0].l2_gas - 1) * 100
    assert.ok(Math.abs(codeChange(series) - actual) < 0.005, series.id)
    const old = cohorts[older[0]].groups[series.id]
    if (old)
      assert.ok(
        describeGas(rounds[0], history).includes(
          `the same code read ${(old.l2_gas / old.tests / 1e6).toFixed(3)} M`,
        ),
        series.id,
      )
  }
  const last = pairs[commits.at(-1)[0]]
  for (const name of ["striped", "uniform", "bridge", "banner", "reverse", "refresh"])
    assert.ok(Object.keys(last[name]).length >= 2)
  // A change too small for one decimal is still not nothing.
  assert.equal(share(-0.04), "−0.04%")
  // The importer refuses a commit that changes tools without saying that the code is the same.
  const mixed = JSON.parse(kept)
  Object.values(mixed).at(-1).versions.scarb = "scarb 2.23.0"
  assert.throws(() => mathRuns(mixed), /other tools/)
})
test("Each Ethereum run keeps its 15 block times, and an interval and change that follow from them", () => {
  const url = new URL("../src/data/content/stwo-ethereum/board.json", root)
  const text = readFileSync(url, "utf8")
  const board = JSON.parse(text)
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length
  const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-4, what)
  const basket = board.blocks.map(({ block }) => block).toSorted()
  const open = new Set(board.submissions.filter((s) => s.state !== "merged").map((s) => s.id))
  const times = ({ blocks }) => new Map(blocks.map(({ block, total }) => [block, total]))
  const best = new Map()
  for (const run of board.rounds) {
    const { id, blocks, interval, versus, hardware } = run
    assert.deepEqual(blocks.map(({ block }) => block).toSorted(), basket, id)
    for (const { status, total, trials } of blocks)
      assert.ok(status === "accepted" && trials[0] === total, id)
    close(run.mean, mean([...times(run).values()]), id)
    assert.ok(interval.low < run.mean && run.mean < interval.high, id)
    const before = best.get(hardware)
    assert.equal(versus?.round, before?.id, id)
    if (before !== undefined) {
      close(versus.seconds.value, run.mean - before.mean, id)
      close(versus.percent.value, (run.mean / before.mean - 1) * 100, id)
      for (const { value, low, high } of [versus.seconds, versus.percent])
        assert.ok(low < value && value < high, id)
    }
    if (!open.has(run.submission) && !(before?.mean <= run.mean)) best.set(hardware, run)
  }
  for (const { id, blocks } of board.partial)
    assert.ok(blocks.filter(({ status }) => status === "accepted").length < basket.length, id)
  // The challenge repository is private, so nothing links into it and nothing internal is copied.
  if (!board.source.repoPublic) assert.ok(!text.includes("/stwo-ethereum-challenge/"))
  for (const leak of [/\b[0-9a-f]{64}\b/, /runpod|fleet-|"pid"/i, /\b\d{1,3}(\.\d{1,3}){3}\b/])
    assert.doesNotMatch(text, leak)
  const { rv64 } = manifest.progress
  for (const { rounds, history } of [rv64, ...rv64.more]) {
    const { spread, samples } = history
    for (const list of [spread.low, spread.high, samples.values])
      assert.equal(list.length, rounds.length)
    // Readers pair the published lists by position, so each has to follow the published block numbers.
    assert.deepEqual(samples.blocks.toSorted(), basket)
    for (const [index, { name, again = [], versus }] of rounds.entries()) {
      const run = board.rounds.find(({ label }) => label === name)
      const recorded = new Map(run.blocks.map((item) => [item.block, item]))
      const values = samples.values[index]
      assert.equal(values.length, basket.length)
      for (const [at, block] of samples.blocks.entries())
        assert.equal(values[at], Number(recorded.get(block).total.toFixed(3)), `${name} ${block}`)
      for (const { block, times: each } of again)
        assert.deepEqual(
          each,
          recorded.get(block).trials.map((value) => Number(value.toFixed(3))),
        )
      if (versus === undefined) continue
      const before = samples.values[rounds.findIndex((other) => other.name === versus.name)]
      assert.equal(values.filter((value, at) => value < before[at]).length, versus.faster, name)
    }
  }
})
test("Every game station shows what has changed, and every live one has its files", () => {
  assert.deepEqual(Object.keys(games.progress).toSorted(), Object.keys(games.nodes).toSorted())
  for (const [id, { rounds, history, live, gauges, note }] of Object.entries(games.progress)) {
    assert.ok(note.length > 0 && (gauges ?? rounds ?? history.points).length > 0, id)
    for (const { runs, title } of gauges ?? []) {
      assert.ok(runs.length > 1 && runs[0].state === "Starting point", title)
      assert.ok(
        runs.every(({ at }, index) => index === 0 || at >= runs[index - 1].at),
        title,
      )
      assert.ok(
        runs.every(({ against }, index) => (against === undefined) === (index === 0)),
        title,
      )
      assert.equal(new Set(runs.map(({ name }) => name)).size, runs.length, title)
    }
    assert.ok(live !== true || rounds.length > 1, id)
    for (const { name, change } of rounds ?? []) assert.ok(name.length > 0 && change.length > 0, id)
    if (history !== undefined) {
      const { names, points, axis } = history
      const times = points.map(([at]) => (axis === "seconds" ? at : Date.parse(`${at}Z`)))
      assert.ok(
        points.length > 1 && times.every((at, index) => index === 0 || at > times[index - 1]),
        id,
      )
      for (const row of points)
        assert.ok(row.length === names.length + 1 && row.slice(1).every((value) => value > 0), id)
      for (const { at } of rounds ?? [])
        assert.ok(at === undefined || points.some(([date]) => date === at), id)
    }
  }
})
test("Packed models open, and their arrays fit", () => {
  for (const name of ["pine", "cottage", "debris"]) {
    const data = gunzipSync(readFileSync(new URL(`games/${name}.bin`, root)))
    const length = data.readUInt32LE(0)
    const { arrays } = JSON.parse(data.subarray(4, 4 + length).toString())
    const width = { int8: 1, uint8: 1, int16: 2, uint16: 2 }
    for (const [type, offset, count] of Object.values(arrays))
      assert.ok(4 + length + offset + count * width[type] <= data.length, name)
  }
})

const proofs = new URL("proofs/atlas.json.gz", root)
test(
  "The proof atlas is whole, and holds no private source or links",
  {
    skip: existsSync(proofs) ? false : "proof data is not installed",
  },
  () => {
    const text = gunzipSync(readFileSync(proofs)).toString()
    const atlas = JSON.parse(text)
    const nodes = new Map(atlas.nodes.map((node) => [node.id, node]))
    assert.equal(nodes.size, atlas.nodes.length)
    for (const node of atlas.nodes) {
      assert.ok(node.signature.length > 0, node.id)
      for (const id of [...node.body, ...node.type]) assert.ok(nodes.has(id), `${node.id} → ${id}`)
    }
    if (!openProjects(atlas).has("vm")) assert.doesNotMatch(text, /\bCVM-\d/)
    const repositories = ["https://github.com/teddyjfpender/hairy-cairo/"]
    if (openProjects(atlas).has("vm"))
      repositories.push("https://github.com/starknet-innovation/cairo-vm-lean/")
    for (const [url] of text.matchAll(/https?:[^"\\ ]+/g))
      assert.ok(
        repositories.some((repository) => url.startsWith(repository)),
        url,
      )
    const tokens = readFileSync(
      new URL("../packages/ui/src/styles/tokens.css", import.meta.url),
      "utf8",
    )
    assert.equal(new Set(atlas.lines.map((line) => line.color)).size, atlas.lines.length)
    for (const { code, color, stops } of atlas.lines) {
      // Execution is drawn in ink. The others share the colours of the site's own lines.
      assert.ok(code === "T" || tokens.includes(`: ${color};`), code)
      for (const stop of stops) {
        assert.ok(nodes.has(stop.id) && stop.label.length > 0 && stop.text.length > 0, stop.id)
        assert.equal(stop.exercise?.source, undefined, stop.id)
      }
    }
    assert.ok(atlas.tours.length > 0)
    for (const { title, steps } of atlas.tours)
      for (const [i, { id }] of steps.entries())
        assert.ok(i === 0 || nodes.get(steps[i - 1].id).body.includes(id), title)
  },
)
const content = (name) =>
  JSON.parse(readFileSync(new URL(`../apps/web/src/data/content/${name}.json`, import.meta.url)))
/** The projects whose source may be on the site. scripts/pack-proofs.mjs marks the others private. */
const openProjects = (atlas) =>
  new Set(
    atlas.projects.filter((item) => item.revision !== "Private repository").map((item) => item.id),
  )
const projectOf = (id) => id.slice(0, id.indexOf("/"))
const withProofs = { skip: existsSync(proofs) ? false : "proof data is not installed" }
const readProofs = () => {
  const atlas = JSON.parse(gunzipSync(readFileSync(proofs)))
  const claims = atlas.lines.flatMap((line) => line.stops.map((stop) => stop.id))
  return { atlas, claims, nodes: new Map(atlas.nodes.map((node) => [node.id, node])) }
}
test(
  "The course has every claim on the map once, after the claims its proof uses",
  withProofs,
  () => {
    const { claims, nodes } = readProofs()
    const { parts, further, ideas } = content("proof-course")
    const order = parts.flatMap((part) => part.claims)
    assert.deepEqual([...order, ...further.map(({ id }) => id)].toSorted(), claims.toSorted())
    for (const [at, id] of order.entries()) {
      const seen = new Set()
      const visit = (from) => {
        for (const use of nodes.get(from).body) {
          if (seen.has(use)) continue
          seen.add(use)
          const place = order.indexOf(use)
          // Contents promises this order, so a claim that is only further reading breaks it too.
          assert.ok(
            place < at && (place !== -1 || !claims.includes(use)),
            `${id} comes before ${use}`,
          )
          visit(use)
        }
      }
      visit(id)
    }
    for (const id of Object.keys(ideas)) assert.ok(order.includes(id), id)
  },
)
test("Every claim has its words, and they are short", withProofs, () => {
  const { claims } = readProofs()
  const guide = content("proof-guide")
  assert.deepEqual(Object.keys(guide).toSorted(), claims.toSorted())
  for (const [id, { says, matters, not, check }] of Object.entries(guide))
    for (const text of [says, matters, not, check.question, check.answer])
      assert.ok(text.length > 0 && text.split(" ").length <= 36, id)
})
test("The notes on a proof cover each line of its source once, in order", withProofs, () => {
  const { atlas, claims, nodes } = readProofs()
  const open = openProjects(atlas)
  const notes = content("proof-notes")
  assert.deepEqual(
    Object.keys(notes).toSorted(),
    claims.filter((id) => open.has(projectOf(id))).toSorted(),
  )
  for (const [id, { idea, steps }] of Object.entries(notes)) {
    assert.ok(idea.length > 0, id)
    let line = 1
    for (const { from, to, text } of steps) {
      assert.ok(from === line && to >= from && text.length > 0, `${id}, line ${line}`)
      line = to + 1
    }
    assert.equal(line - 1, nodes.get(id).source.split("\n").length, id)
  }
})
test("Source is there for the public projects, and for no other", withProofs, () => {
  const { atlas, claims, nodes } = readProofs()
  const open = openProjects(atlas)
  const names = read("proofs/names.json")
  assert.ok(open.has("hc"))
  for (const node of atlas.nodes) {
    const isOpen = open.has(projectOf(node.id))
    assert.equal(node.source !== undefined, isOpen, node.id)
    assert.ok(isOpen || (node.mentions === undefined && node.url === undefined), node.id)
  }
  for (const [id, item] of Object.entries(names)) {
    const isOpen = open.has(projectOf(id))
    assert.equal(item.source !== undefined, isOpen, id)
    assert.ok(isOpen || (item.url === undefined && item.signature.length > 0), id)
  }
  for (const id of claims) {
    const { source, start, mentions = [], type } = nodes.get(id)
    for (const use of type) assert.ok(Object.hasOwn(names, use), use)
    for (const [target, line, from, to] of mentions) {
      assert.ok(Object.hasOwn(names, target), target)
      assert.ok(source.split("\n")[line - start]?.slice(from, to).length === to - from, id)
    }
  }
})
/** The steps of a note that only go over lines of the statement, which has its own formulas. */
const isOfStatement = ({ text }) => /^(?:The statement|What we (?:are given|must show))/.test(text)
const linesOf = ({ statement, steps = [] }) => [
  ...statement.map(({ tex }) => tex),
  ...steps.flatMap(({ lines }) => lines),
]
test("Every claim has its statement in maths, with nothing in it left out", withProofs, () => {
  const { claims, nodes } = readProofs()
  const maths = content("proof-maths")
  assert.equal(claims.length, 48)
  assert.deepEqual(Object.keys(maths.claims).toSorted(), claims.toSorted())
  const order = ["let", "given", "then"]
  for (const [id, { statement, where }] of Object.entries(maths.claims)) {
    const parts = statement.map(({ part }) => order.indexOf(part))
    assert.ok(parts.includes(2) && !parts.includes(-1), id)
    assert.deepEqual(
      parts,
      parts.toSorted((a, b) => a - b),
      id,
    )
    // Each value and each condition of the Lean is in one formula, and no formula adds another.
    const covered = statement.flatMap(({ part, of = [] }) => of.map((label) => [label, part]))
    const binders = (nodes.get(id).binders ?? []).map(({ label, hypothesis }) => [
      label,
      hypothesis ? "given" : "let",
    ])
    assert.deepEqual(covered.toSorted(), binders.toSorted(), id)
    assert.ok(where.length > 0 && new Set(where).size === where.length, id)
  }
  const names = read("proofs/names.json")
  const used = new Set(Object.values(maths.claims).flatMap(({ where }) => where))
  assert.deepEqual(Object.keys(maths.definitions).toSorted(), [...used].toSorted())
  for (const [key, { text, names: about }] of Object.entries(maths.definitions)) {
    assert.ok(text.length > 0 && text.length <= 230, key)
    for (const id of about) assert.ok(Object.hasOwn(names, id), id)
  }
})
test(
  "Each step of a public proof has its line of maths, and no private proof has one",
  withProofs,
  () => {
    const { atlas } = readProofs()
    const open = openProjects(atlas)
    const notes = content("proof-notes")
    for (const [id, { steps }] of Object.entries(content("proof-maths").claims)) {
      if (!open.has(projectOf(id))) {
        assert.equal(steps, undefined, `${id} is private, so how it is proved stays out`)
        continue
      }
      assert.ok(steps !== undefined, `${id} is public now, so its steps need their formulas`)
      // A condition of a list is assumed and has no proof, so its note goes over the statement only.
      const wanted = id.endsWith("Gas.Sound.credit")
        ? []
        : notes[id].steps.filter((step) => !isOfStatement(step))
      const places = (list) => list.map(({ from, to }) => `${from} to ${to}`)
      assert.deepEqual(places(steps), places(wanted), id)
      for (const { from, lines } of steps)
        assert.ok(lines.length > 0 && lines.length <= 3, `${id}, line ${from}`)
    }
  },
)
test("The maths of a private claim uses only names that are public", withProofs, () => {
  const { atlas, claims, nodes } = readProofs()
  const open = openProjects(atlas)
  const names = read("proofs/names.json")
  const maths = content("proof-maths")
  const secret = claims.filter((id) => !open.has(projectOf(id)))
  const words = (from) => new Set(JSON.stringify(from).match(/[\p{L}\p{N}_']+/gu))
  const known = words([names, claims.map((id) => [nodes.get(id).binders, nodes.get(id).claim])])
  assert.ok(open.has("vm") || secret.length === 30)
  for (const id of secret) {
    const claim = maths.claims[id]
    assert.deepEqual(Object.keys(claim).toSorted(), ["statement", "where"], id)
    const { binders = [], claim: says, signature, type } = nodes.get(id)
    const own = words([binders, says, signature, type, type.map((use) => names[use])])
    const signs = claim.where.map((key) => maths.definitions[key])
    const all = [
      ...linesOf(claim).map((tex) => [tex, own]),
      // A sign can serve several claims, so its names can be those of any public statement.
      ...signs.map((sign) => [sign.tex, known]),
    ]
    for (const [tex, allowed] of all) {
      for (const [, name] of tex.matchAll(/\\(?:fn|type|var)\{([^}]*)\}/g))
        assert.ok(allowed.has(name), `${id}: ${name}`)
      assert.doesNotMatch(tex, /\\text\{(?:To show|Assume|With|but )/, id)
    }
    for (const { text, names: about } of signs) {
      // Words only: no Lean, and nothing on how a claim is proved.
      assert.doesNotMatch(text, /:=|=>|⟨|\b(?:proof|proved|lemma|theorem|induction)\b/i, id)
      for (const use of about) assert.ok(type.includes(use) || Object.hasOwn(names, use), use)
    }
  }
})
test("Each formula can be drawn, and said in words", withProofs, () => {
  const { macros, definitions, claims } = content("proof-maths")
  const all = [
    ...Object.entries(definitions).map(([key, { tex }]) => [key, tex]),
    ...Object.entries(claims).flatMap(([id, claim]) => linesOf(claim).map((tex) => [id, tex])),
  ]
  assert.ok(all.length > 500)
  for (const [id, tex] of all) {
    const html = drawTex(tex, macros)
    assert.ok(html.includes('aria-hidden="true"') && !html.includes("katex-error"), id)
    const words = sayTex(tex)
    assert.ok(words.length > 0, id)
    assert.doesNotMatch(words, /[\\{}_^$&]|undefined|\s,|\s\s/, `${id}: ${words}`)
  }
  // The page tells the formulas of one place apart by their words.
  for (const [id, { statement, where, steps = [] }] of Object.entries(claims))
    for (const set of [
      statement.map(({ tex }) => tex),
      where.map((key) => definitions[key].tex),
      ...steps.map(({ lines }) => lines),
    ])
      assert.equal(new Set(set.map(sayTex)).size, set.length, id)
  assert.throws(() => drawTex("\\nope", macros))
  assert.throws(() => sayTex("\\nope"))
  assert.equal(sayTex("\\fn{Sum}_m(a,b,r)"), "Sum sub m of a, b, r")
  assert.equal(
    sayTex("a+b<2^{64}\\implies x\\ne\\none"),
    "a plus b is less than 2 to the power 64, implies x is not equal to no value",
  )
})
test("Lean is cut into coloured pieces, and none of it is lost", withProofs, () => {
  const { nodes } = readProofs()
  const names = read("proofs/names.json")
  const all = [...nodes.values(), ...Object.values(names)]
    .flatMap(({ source, signature, claim }) => [source, signature, claim])
    .filter((text) => text !== undefined)
  for (const text of new Set(all)) {
    const lines = readLean(text, [])
    assert.equal(lines.map((line) => line.map((token) => token.text).join("")).join("\n"), text)
    for (const line of lines)
      for (const { word } of line) assert.ok(word === undefined || meaningOf(word) !== undefined)
  }
  /** The kind of a piece of a source, by its text. The first one counts. */
  const kinds = (source, ...texts) => {
    const tokens = readLean(source, []).flat()
    return texts.map((text) => tokens.find((token) => token.text === text)?.kind)
  }
  const cases = [
    [
      "theorem add (n : Nat) : n < 2 := by",
      ["theorem", "add", "n", "Nat", "2", ":="],
      "keyword def bound type number sign",
    ],
    ["  simp only [foo] at h", ["simp", "only", "at", "foo"], "tactic tactic tactic "],
    ["  exact ⟨h.1, h.only⟩", ["exact", "1", "only"], "tactic  "],
    ["∀ i V, L.dom i → R i V", ["∀", "i", "V", "L", "R", "dom"], "sign bound bound bound bound "],
    ["  | ret hp hv => exact .ret hp", ["hp"], "bound"],
    [
      "  cases d with\n  | sure k => rfl\n  | other => omega",
      ["sure", "other", "k", "rfl", "omega"],
      "ctor ctor bound ctor tactic",
    ],
    ["  = some (.invoke x brs)", ["some", "invoke", "brs"], "ctor ctor "],
    ["inductive Op where\n  | add (x : Nat)", ["Op", "add", "x"], "def ctor bound"],
    ["  | a :: as => b", ["a", "as"], "bound bound"],
    ["-- by omega", ["-- by omega"], "comment"],
    ['if n == "by 2" then xs.map (·.val)', ['"by 2"', "then", "·", "val"], "number keyword sign "],
    [
      "  have ok := h\n  simp only [Node.ok] at ok\n  cases h with\n  | _ => exact Except.ok x",
      ["ok", "Node.ok", "_", "Except.ok"],
      "bound   ctor",
    ],
    ["  obtain ⟨na, ok, keep⟩ := h\n  exact ok", ["ok"], "bound"],
    ["  have left : Felt := this", ["have", "Felt", "this"], "tactic type bound"],
  ]
  for (const [source, texts, expected] of cases)
    assert.equal(kinds(source, ...texts).join(" "), expected, source)
})
// Run with PROOF_EXPORT=<joint.source.atlas.json> to look for private proofs in every file of the site.
const exported = process.env.PROOF_EXPORT
test(
  "No line of a private proof is in any file of the site",
  { skip: exported === undefined ? "PROOF_EXPORT is not set" : withProofs.skip },
  () => {
    const open = openProjects(readProofs().atlas)
    const full = JSON.parse(readFileSync(exported, "utf8"))
    const squash = (text) => text.replaceAll(/\s+/g, " ")
    // Statements, comments and public source are on the site already, so a line from them proves nothing.
    const known = squash(
      full.nodes
        .flatMap(({ id, signature, claim, doc, binders, source }) => [
          signature,
          claim,
          doc,
          ...(binders ?? []).map(({ type }) => type),
          ...(open.has(projectOf(id)) ? [source] : []),
        ])
        .join("\n"),
    )
    const secret = new Set(
      full.nodes
        .filter(({ id }) => !open.has(projectOf(id)))
        .flatMap(({ source }) => source.split("\n").map((line) => squash(line.trim())))
        .filter((line) => line.length > 18 && !known.includes(line)),
    )
    assert.ok(open.has("vm") || secret.size > 1000)
    const site = new URL("../apps/web/", import.meta.url)
    const files = ["public", "src"].flatMap((folder) =>
      readdirSync(new URL(`${folder}/`, site), { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && /\.(?:json|gz|tsx?|css|txt|md)$/.test(file.name))
        .map((file) => path.join(file.parentPath, file.name)),
    )
    for (const file of files) {
      const bytes = readFileSync(file)
      const raw = (file.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString()
      const text = squash(raw.replaceAll("\\n", "\n").replaceAll('\\"', '"'))
      for (const line of secret) assert.ok(!text.includes(line), `${file}: ${line}`)
    }
  },
)
test("Every guide belongs to a station and stays on the site", () => {
  for (const map of maps)
    for (const [id, { label, href }] of Object.entries(map.guides ?? {}))
      assert.ok(Object.hasOwn(map.nodes, id) && label.length > 0 && href.startsWith("/"), id)
})
test("The Ethereum mission lives on its station, and nothing links to the page it had", () => {
  const src = new URL("../src/", root)
  const files = readdirSync(src, { recursive: true }).filter((name) => /\.tsx?$/.test(name))
  assert.ok(files.length > 100)
  for (const name of files)
    assert.doesNotMatch(readFileSync(new URL(name, src), "utf8"), /missions\/stwo-ethereum/, name)
  const config = readFileSync(new URL("../next.config.ts", root), "utf8")
  assert.match(config, /source: "\/missions\/stwo-ethereum\/:rest\*"/)
  assert.match(config, /destination: "https:\/\/starknet\.autoresearch\.fun\/rv64"/)
  assert.ok(Object.hasOwn(manifest.nodes, "rv64"))
})
/** Just enough of a browser for the theme's script: one page, and what it may keep. */
function themePage({ cookie = "", storage = {}, refused = false, device = "light" } = {}) {
  const jar = new Map(cookie === "" ? [] : [cookie.split("=")])
  const heard = new Map()
  const listen = (type, run) => heard.set(type, run)
  const refuse = () => {
    if (refused) throw new Error("refused")
  }
  const html = { dataset: { theme: "light" }, getBoundingClientRect: String }
  const head = []
  const document = {
    documentElement: html,
    head: { append: (node) => head.push(node) },
    createElement: () => ({ remove: String }),
    querySelector: () => head.find((node) => node.name === "theme-color") ?? null,
    addEventListener: listen,
    get cookie() {
      refuse()
      return [...jar].map((pair) => pair.join("=")).join("; ")
    },
    set cookie(line) {
      refuse()
      const [name, value] = line.split(";")[0].split("=")
      if (value !== "") jar.set(name, value)
    },
  }
  let rebuilt
  const scheme = { matches: device === "dark", addEventListener: (_, run) => (scheme.run = run) }
  const window = {
    location: { hostname: "gaming.autoresearch.fun" },
    addEventListener: listen,
    matchMedia: () => scheme,
  }
  class Element {
    closest = String
  }
  runInNewContext(themeInitScript, {
    window,
    Element,
    document,
    localStorage: {
      getItem: (key) => (refuse(), storage[key] ?? null),
      setItem: (key, value) => (refuse(), (storage[key] = value)),
    },
    MutationObserver: class {
      constructor(run) {
        rebuilt = run
      }
      observe = String
    },
  })
  return {
    html,
    jar,
    storage,
    bars: () => document.querySelector().content,
    theme: window.arTheme,
    hear: (type) => heard.get(type)(),
    press: () => heard.get("click")({ target: new Element() }),
    setDevice(theme) {
      scheme.matches = theme === "dark"
      scheme.run()
    },
    /** React clears the attributes of the page and writes its own. */
    rebuild() {
      html.dataset.theme = "light"
      rebuilt()
    },
  }
}
test("The theme is the visitor's choice, and stays when React rebuilds the page", () => {
  assert.equal(themePage().html.dataset.theme, "light")
  const page = themePage({ cookie: "ar-theme=dark", storage: { "ar-theme": "light" } })
  assert.equal(page.html.dataset.theme, "dark")
  assert.equal(page.storage["ar-theme"], "dark")
  page.rebuild()
  assert.equal(page.html.dataset.theme, "dark")
})
test("Without a choice the theme is the device's, and follows it until the button is pressed", () => {
  for (const device of ["light", "dark"]) {
    const page = themePage({ device })
    assert.equal(page.html.dataset.theme, device)
    page.rebuild()
    assert.equal(page.html.dataset.theme, device)
    // What the device says is not a choice, so it is not kept.
    assert.equal(page.jar.size, 0)
  }
  const page = themePage({ device: "dark" })
  let told = 0
  page.theme.subscribe(() => told++)
  page.setDevice("light")
  assert.deepEqual([page.html.dataset.theme, page.theme.get(), told], ["light", "light", 1])
  page.press()
  page.setDevice("dark")
  page.setDevice("light")
  assert.equal(page.html.dataset.theme, "dark")
  assert.equal(themePage({ cookie: "ar-theme=light", device: "dark" }).theme.get(), "light")
})
test("A theme chosen before there was a cookie is kept, and shared", () => {
  const page = themePage({ storage: { "ar-theme": "dark" } })
  assert.equal(page.html.dataset.theme, "dark")
  assert.equal(page.jar.get("ar-theme"), "dark")
})
test("A page that was kept, made ready or left open takes the theme chosen since", () => {
  for (const event of ["pageshow", "prerenderingchange", "visibilitychange", "focus", "storage"]) {
    const page = themePage({ cookie: "ar-theme=light" })
    let told = 0
    page.theme.subscribe(() => told++)
    page.jar.set("ar-theme", "dark")
    page.hear(event)
    assert.equal(page.html.dataset.theme, "dark", event)
    assert.equal(told, 1, event)
  }
})
test("The button works from the start, and its choice is kept for every subdomain", () => {
  const page = themePage()
  for (const theme of ["dark", "light"]) {
    page.press()
    assert.equal(page.html.dataset.theme, theme)
    assert.equal(page.jar.get("ar-theme"), theme)
  }
})
test("With cookies and storage refused, the theme lasts as long as the page", () => {
  const page = themePage({ refused: true })
  page.press()
  for (const event of ["pageshow", "focus"]) page.hear(event)
  page.rebuild()
  assert.equal(page.html.dataset.theme, "dark")
  assert.equal(page.theme.get(), "dark")
})
test("The bars of a phone have the colour of the page", () => {
  const css = readFileSync(new URL("../packages/ui/src/styles/tokens.css", import.meta.url), "utf8")
  const papers = [...css.matchAll(/--ar-bg: oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)/g)]
  assert.equal(papers.length, 2)
  for (const [index, [, ...parts]] of papers.entries()) {
    const [light, chroma, hue] = parts.map(Number)
    const a = chroma * Math.cos((hue * Math.PI) / 180)
    const b = chroma * Math.sin((hue * Math.PI) / 180)
    const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3
    const hex = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((c) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)))
    const page = themePage({ cookie: `ar-theme=${["light", "dark"][index]}` })
    assert.equal(page.bars(), `#${hex.map((c) => c.toString(16).padStart(2, "0")).join("")}`)
  }
})
test("Nothing waits for a scroll before it can be seen", () => {
  for (const folder of ["../apps/web/src/", "../packages/ui/src/"]) {
    const src = new URL(folder, import.meta.url)
    for (const name of readdirSync(src, { recursive: true }).filter((file) => /\.tsx$/.test(file)))
      assert.doesNotMatch(readFileSync(new URL(name, src), "utf8"), /whileInView/, name)
  }
})
