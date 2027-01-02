// Read one immutable checkout. Only the data files are consumed, never repository code.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const groups = {
  all: "Original suite",
  alexandria_math: "Math",
  alexandria_bytes: "Bytes",
  alexandria_data_structures: "Data structures",
  alexandria_encoding: "Encoding",
  alexandria_evm: "EVM",
  alexandria_btc: "BTC",
  alexandria_storage: "Storage",
  legacy: "Prior CRDT suite",
  sequences: "Sequences",
  terrain: "Terrain",
  workshop: "Workshop",
  packed: "Packed builds",
  palettes: "Palettes",
  editor: "Editor",
  causal: "Causal map",
  quota: "Quotas",
}
function belongs(id, key) {
  if (id === "all") return true
  if (id === "legacy") return key.startsWith("alexandria_crdt")
  const [pkg, suite, test] = key.split("::")
  if (id.startsWith("alexandria_"))
    return ["", "_tests", "_unittest", "_integrationtest"].some((s) => pkg === id + s)
  if (id === "workshop" || id === "packed")
    return (
      pkg === "alexandria_crdt_storage_integrationtest" &&
      suite === "workshop" &&
      test.startsWith(id === "packed" ? "blueprint_" : "workshop_")
    )
  return (
    pkg === "alexandria_crdt" &&
    suite ===
      {
        sequences: "tests",
        terrain: "voxel_tests",
        palettes: "palette_tests",
        editor: "editor_tests",
        causal: "causal_tests",
        quota: "quota_tests",
      }[id]
  )
}

function measure(keys, rows, prior) {
  const values = keys.map((k) => rows[k][2]).sort((a, b) => a - b)
  const tests = values.length
  const total = (fn) => keys.reduce((sum, k) => sum + fn(rows[k]), 0)
  return {
    tests,
    l2_gas: total((r) => r[2]),
    sierra_gas: total((r) => r[3]),
    l1_data_gas: total((r) => r[1]),
    reads: total((r) => r[4].StorageRead ?? 0),
    writes: total((r) => r[4].StorageWrite ?? 0),
    median_low_l2: values[Math.floor((tests - 1) / 2)],
    p95_l2: values[Math.ceil(tests * 0.95) - 1],
    ...(prior
      ? {
          matched: {
            cheaper: keys.filter((k) => rows[k][2] < prior[k][2]).length,
            dearer: keys.filter((k) => rows[k][2] > prior[k][2]).length,
          },
        }
      : {}),
  }
}

export function alexandria(local = process.env.ALEXANDRIA_DIR) {
  const dir = local || mkdtempSync(join(tmpdir(), "alexandria-"))
  try {
    if (!local)
      execFileSync("git", [
        "clone",
        "--quiet",
        "--single-branch",
        "--branch",
        "main",
        "--filter=blob:none",
        "--no-checkout",
        "https://github.com/teddyjfpender/alexandria.git",
        dir,
      ])
    const git = (...args) =>
      execFileSync("git", args, { cwd: dir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    const source = git("rev-parse", "HEAD").trim()
    const file = (name) => git("show", source + ":bench/" + name)
    const raw = file("history.json")
    const cohorts = {},
      baseline = {},
      pairs = {},
      stress = {}
    let previous = null,
      prior
    for (const [commit, entry] of Object.entries(JSON.parse(raw))) {
      if (
        !/^[a-f0-9]{40}$/.test(commit) ||
        entry.previous !== previous ||
        entry.file !== "runs/" + commit + ".json"
      )
        throw Error("Broken Alexandria history at " + commit)
      const text = file(entry.file)
      if (createHash("sha256").update(text).digest("hex") !== entry.sha256)
        throw Error("Snapshot digest mismatch " + commit)
      const { tests: rows } = JSON.parse(text)
      if (Object.keys(rows).length !== entry.totals.tests)
        throw Error("Incomplete snapshot " + commit)
      const subject = git("log", "-1", "--format=%s", commit).trim()
      if (!subject) throw Error("Missing commit " + commit)
      const point = (cohorts[commit] = { sha256: entry.sha256, subject, groups: {} })
      for (const id of Object.keys(groups)) {
        if (id === "legacy" && !baseline[id] && !commit.startsWith("14f7d11")) continue
        const keys = baseline[id] ?? Object.keys(rows).filter((k) => belongs(id, k))
        if (!keys.length) continue
        if (keys.some((k) => !Object.hasOwn(rows, k)))
          throw Error("Missing fixed workload in " + commit + " / " + id)
        point.groups[id] = measure(keys, rows, baseline[id] ? prior : null)
        baseline[id] = keys
      }
      const gas = (keys) => keys.reduce((sum, k) => sum + rows[k][2], 0)
      stress[commit] = {
        all: point.groups.all.l2_gas,
        stress: gas(baseline.all.filter((k) => k.endsWith("::bit_array::test_stress_test"))),
      }
      const comparisons = {}
      for (const [id, names] of Object.entries({
        striped: ["striped_layer_points", "striped_layer_ranges", "striped_layer_palette"],
        uniform: [
          "homogeneous_layer_points",
          "homogeneous_layer_ranges",
          "homogeneous_layer_palette",
        ],
        banner: ["blueprint_banner_single_calls", "blueprint_banner_compact"],
        bridge: ["blueprint_renovation_single_calls", "blueprint_renovation_compact"],
        reverse: ["reference_reverse_64", "indexed_reverse_64"],
        refresh: ["causal_refresh_64_explicit", "causal_refresh_64_compressed"],
      })) {
        const selected = Object.keys(rows).filter(
          (k) => k.startsWith("alexandria_crdt") && names.includes(k.split("::").at(-1)),
        )
        if (selected.length === names.length)
          comparisons[id] = Object.fromEntries(selected.map((k) => [k, measure([k], rows, null)]))
      }
      if (Object.keys(comparisons).length) pairs[commit] = comparisons
      previous = commit
      prior = rows
    }
    return { raw, data: { source, cohorts, pairs, stress } }
  } finally {
    if (!local) rmSync(dir, { recursive: true, force: true })
  }
}
