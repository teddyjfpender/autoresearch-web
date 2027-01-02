// Prepares an exported proof atlas for the site:
//
//   node scripts/pack-proofs.mjs joint.source.atlas.json
//
// It writes two files to apps/web/public/proofs/:
//   atlas.json.gz  every declaration, for the diagram, the search and the tours
//   names.json     what each name means that is written in a claim on the map
//
// Lean source goes out for Hairy Cairo only. The Cairo VM repository is not public, so its source,
// its links and any sentence about its proofs stay behind. On the day it opens, run:
//
//   node scripts/pack-proofs.mjs joint.source.atlas.json --with-source vm --notes proof-notes.vm.json
//
// That adds its source and links, and puts its proof notes in with the others in
// apps/web/src/data/content/proof-notes.json. Nothing else has to change.
//
// --out <folder> writes everything to that folder instead, to try it without touching the site.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { gzipSync } from "node:zlib"

const REPOSITORIES = {
  hc: "https://github.com/teddyjfpender/hairy-cairo/",
  vm: "https://github.com/starknet-innovation/cairo-vm-lean/",
}
const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "with-source": { type: "string", multiple: true, default: [] },
    notes: { type: "string" },
    out: { type: "string" },
  },
})
const [input] = positionals
if (input === undefined)
  throw new Error(
    "Usage: node scripts/pack-proofs.mjs <atlas.json> [--with-source vm] [--notes <file>] [--out <folder>]",
  )
const open = new Set(["hc", ...options["with-source"]])
for (const id of open) if (!(id in REPOSITORIES)) throw new Error(`No project "${id}"`)
const projectOf = (id) => id.slice(0, id.indexOf("/"))

// The light values in packages/ui/src/styles/tokens.css, by line code. Execution is drawn in ink.
const COLORS = {
  M: "#e32017",
  D: "#003688",
  B: "#ee7c0e",
  L: "#00782a",
  G: "#6950a1",
  E: "#9b0056",
  H: "#00a4a7",
  T: "#111111",
}

const atlas = JSON.parse(readFileSync(input, "utf8"))

// A proof with a hole in it does not go out. Lean marks one with the axiom sorryAx, through every use.
const STANDARD = new Set(["propext", "Classical.choice", "Quot.sound"])
for (const { id, axioms } of atlas.nodes) {
  const other = axioms.find((name) => !STANDARD.has(name))
  if (other !== undefined) throw new Error(`${id} rests on ${other}, so its proof is not finished`)
}

// Only these fields go out, so a field added by a later exporter stays behind until someone adds it.
const FIELDS =
  "id name module kind start end signature doc logic claim clauses binders axioms body type via external url"
const keep = (value, names) =>
  Object.fromEntries(names.split(" ").flatMap((key) => (key in value ? [[key, value[key]]] : [])))

const claims = new Set(atlas.lines.flatMap((line) => line.stops.map((stop) => stop.id)))
atlas.nodes = atlas.nodes.map((node) => {
  const kept = keep(node, FIELDS)
  const project = projectOf(node.id)
  if (open.has(project)) {
    kept.source = node.source
    // Where each name stands in the source. Only the claims on the map are read with their names marked.
    if (claims.has(node.id)) kept.mentions = node.mentions ?? []
  }
  if (!open.has(project) || !node.url?.startsWith(REPOSITORIES[project])) delete kept.url
  // Drop sentences about task numbers, which mean nothing outside the project.
  if (kept.url === undefined) kept.doc = kept.doc?.replace(/\s*[^.]*\bCVM-\d+[^.]*\./g, "")
  return kept
})
for (const project of atlas.projects) {
  // A reader can do nothing with a commit they cannot open, so say why there is none.
  if (!open.has(project.id)) project.revision = "Private repository"
}
for (const line of atlas.lines) {
  line.color = COLORS[line.code] ?? line.color
  for (const stop of line.stops)
    if (stop.exercise) stop.exercise = keep(stop.exercise, "title rows")
}

// A claim's text names these. With its proof to read, that is all of it, and otherwise the statement.
const nodes = new Map(atlas.nodes.map((node) => [node.id, node]))
const named = new Set(
  [...claims].flatMap((id) => {
    const { mentions, type } = nodes.get(id)
    // A condition that is assumed, and not proved, is read with the whole list it belongs to.
    const list = id.slice(0, id.lastIndexOf("."))
    return [
      ...type,
      ...(mentions ?? []).map(([other]) => other),
      ...(nodes.has(list) ? [list] : []),
    ]
  }),
)
const names = Object.fromEntries(
  [...named].toSorted().map((id) => {
    const { name, kind, doc, source, signature, url } = nodes.get(id)
    return [id, { name, kind, doc, ...(source ? { source } : { signature }), url }]
  }),
)

const site = fileURLToPath(new URL("../apps/web/", import.meta.url))
const out = options.out ?? path.join(site, "public/proofs")
mkdirSync(out, { recursive: true })
const size = (bytes) => `${(bytes / 1024).toFixed(0)} KB`
const packed = gzipSync(JSON.stringify(atlas), { level: 9 })
writeFileSync(path.join(out, "atlas.json.gz"), packed)
console.log(`atlas.json.gz  ${size(packed.length)}, ${atlas.nodes.length} declarations`)
const list = JSON.stringify(names)
writeFileSync(path.join(out, "names.json"), list)
console.log(
  `names.json     ${size(gzipSync(list).length)} as it is sent, ${named.size} declarations`,
)

if (options.notes !== undefined) {
  const own = path.join(site, "src/data/content/proof-notes.json")
  const all = {
    ...(existsSync(own) ? JSON.parse(readFileSync(own, "utf8")) : {}),
    ...JSON.parse(readFileSync(options.notes, "utf8")),
  }
  const allowed = Object.entries(all).filter(([id]) => claims.has(id) && open.has(projectOf(id)))
  writeFileSync(
    options.out === undefined ? own : path.join(out, "proof-notes.json"),
    JSON.stringify(Object.fromEntries(allowed), null, 2) + "\n",
  )
  console.log(`proof-notes.json  ${allowed.length} claims`)
}
