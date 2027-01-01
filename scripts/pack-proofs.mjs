// Prepares an exported proof atlas for the site:
//   node scripts/pack-proofs.mjs joint.atlas.json
// It removes Lean source and every link to a repository visitors cannot open, gives the lines the
// site's colours, and writes apps/web/public/proofs/atlas.json.gz.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { gzipSync } from "node:zlib"

const PUBLIC = ["https://github.com/teddyjfpender/hairy-cairo/"]
const isPublic = (url) => PUBLIC.some((prefix) => url.startsWith(prefix))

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

const input = process.argv[2]
if (input === undefined) throw new Error("Usage: node scripts/pack-proofs.mjs <atlas.json>")
const atlas = JSON.parse(readFileSync(input, "utf8"))

// Only these fields go out, so a field added by a later exporter stays behind until someone adds it.
const FIELDS =
  "id name module kind start end signature doc logic claim clauses binders axioms body type via external url"
const keep = (value, names) =>
  Object.fromEntries(names.split(" ").flatMap((key) => (key in value ? [[key, value[key]]] : [])))

atlas.nodes = atlas.nodes.map((node) => {
  const kept = keep(node, FIELDS)
  if (!isPublic(node.url ?? "")) delete kept.url
  // Drop sentences about task numbers, which mean nothing outside the project.
  if (kept.url === undefined) kept.doc = kept.doc?.replace(/\s*[^.]*\bCVM-\d+[^.]*\./g, "")
  return kept
})
for (const project of atlas.projects) {
  // A reader can do nothing with a commit they cannot open, so say why there is none.
  if (!atlas.nodes.some((node) => node.id.startsWith(`${project.id}/`) && node.url !== undefined))
    project.revision = "Private repository"
}
for (const line of atlas.lines) {
  line.color = COLORS[line.code] ?? line.color
  for (const stop of line.stops)
    if (stop.exercise) stop.exercise = keep(stop.exercise, "title rows")
}

const out = new URL("../apps/web/public/proofs/", import.meta.url)
mkdirSync(out, { recursive: true })
const packed = gzipSync(JSON.stringify(atlas), { level: 9 })
writeFileSync(new URL("atlas.json.gz", out), packed)
console.log(`${atlas.nodes.length} declarations, ${(packed.length / 1024).toFixed(0)} KB`)
