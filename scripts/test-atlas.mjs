import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import { gunzipSync } from "node:zlib"

import { codeChange, describeGas, share } from "../apps/web/src/features/live/runs-data.ts"
import { clobRuns, ethereumRuns, mathRuns } from "./import-starknet-runs.mjs"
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
test("No station takes an address that a page has", () => {
  for (const map of maps) assert.ok(!Object.hasOwn(map.nodes, "proofs"))
})
test("The runs on the Starknet map match their source, and none of them is a model", () => {
  const { rv64, cairo, clob, math, vm, executor, ...others } = manifest.progress
  assert.ok(vm.races.length > 0 && executor.races.length > 0)
  assert.deepEqual(others, {})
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
test("A change of tools is never counted as a change to the math library", () => {
  const kept = readFileSync(new URL("../src/data/content/gas/math.json", root), "utf8")
  const commits = Object.values(JSON.parse(kept))
  const versions = commits.map((entry) => JSON.stringify(entry.versions).match(/\d+\.\d+\.\d+/g))
  const sameTools = (index) => String(versions[index]) === String(versions[index - 1])
  const close = (a, b, what) => assert.ok(Math.abs(a - b) < 0.002, what)
  const { math } = manifest.progress
  assert.ok(versions.some((_, index) => index > 0 && !sameTools(index)))
  for (const series of [math, ...math.more]) {
    const { rounds, history } = series
    const totals = commits.map(({ totals, packages }) =>
      series.id === "all" ? totals : packages[series.id],
    )
    let code = 1
    for (const [index, run] of rounds.entries()) {
      const { versus, retooled } = run.gas
      const text = describeGas(run, history)
      assert.equal(versus !== undefined, index > 0 && sameTools(index), run.name)
      assert.equal(retooled !== undefined, index > 0 && !sameTools(index), run.name)
      if (index === 0) continue
      // The chart breaks its line wherever these two differ.
      assert.equal(history.tools[index] === history.tools[index - 1], sameTools(index))
      const ratio = totals[index].l2_gas / totals[index - 1].l2_gas
      close((versus ?? retooled).percent, (ratio - 1) * 100, run.name)
      if (sameTools(index)) code *= ratio
      else {
        assert.match(text, /No code changed/)
        const { prices, compiler } = retooled
        close((1 + prices / 100) * (1 + compiler / 100), ratio, run.name)
      }
    }
    close(codeChange(series), (code - 1) * 100, series.id)
  }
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
  const measures = read("games/measures.json")
  for (const [id, { rounds, history, live, chart, note }] of Object.entries(games.progress)) {
    assert.ok(note.length > 0 && (rounds ?? history.points).length > 0, id)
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
    if (measures[id] === undefined) continue
    assert.ok(chart.title.length > 0, id)
    assert.equal(measures[id].length, rounds.length, id)
    assert.equal(new Set(measures[id].map((line) => line.length)).size, 1, id)
  }
})
test("Packed models open, and their arrays fit", () => {
  for (const name of ["courier", "pine", "cottage", "debris"]) {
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
