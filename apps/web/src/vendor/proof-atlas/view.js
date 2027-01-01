// src/index.ts
var arity = {
  atom: 0,
  not: 1,
  and: 2,
  or: 2,
  iff: 2,
  eq: 2,
  ne: 2,
  implies: 2,
  exists: 1,
  forall: 1,
}
function validLogic(x, depth = 0) {
  if (
    !x ||
    depth > 10 ||
    typeof x.text !== "string" ||
    typeof x.op !== "string" ||
    !Object.hasOwn(arity, x.op)
  )
    return false
  if (x.op === "atom") return x.parts === void 0
  return (
    Array.isArray(x.parts) &&
    x.parts.length === arity[x.op] &&
    x.parts.every((c) => validLogic(c, depth + 1))
  )
}
function validMention(n, m, text) {
  if (!Array.isArray(m) || m.length !== 4 || !text) return false
  const [target, line, start, end] = m
  return (
    ((n.body.includes(target) && !n.via["body:" + target]) ||
      (n.type.includes(target) && !n.via["type:" + target])) &&
    Number.isInteger(line) &&
    line >= n.start &&
    line <= n.end &&
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    end > start &&
    end <= text.length &&
    !/[\uDC00-\uDFFF]/.test(text.charAt(start) + text.charAt(end)) &&
    !!text.slice(start, end).trim()
  )
}
var palette = [
  "#e73832",
  "#1062c9",
  "#e99405",
  "#009568",
  "#8051c8",
  "#d33285",
  "#1789a7",
  "#8f6030",
]
function humanize(s) {
  const x = s
    .split(".")
    .pop()
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
  return x.charAt(0).toUpperCase() + x.slice(1)
}
function strings(x) {
  return Array.isArray(x) && x.every((y) => typeof y === "string")
}
function validTrace(trace) {
  const natural = (x) => Number.isSafeInteger(x) && x >= 0
  return (
    typeof trace.actor === "string" &&
    natural(trace.ordinal) &&
    natural(trace.step) &&
    Array.isArray(trace.spans) &&
    trace.spans.every((span) => typeof span.label === "string" && natural(span.count)) &&
    trace.spans.reduce((sum, span) => sum + span.count, 0) === trace.ordinal
  )
}
function validate(a) {
  if (
    a?.version !== 1 ||
    !Array.isArray(a.projects) ||
    !Array.isArray(a.nodes) ||
    !a.nodes.length ||
    !Array.isArray(a.lines)
  )
    throw Error("Expected a Proof Atlas v1 file")
  const ids = new Set(a.nodes.map((n) => n.id)),
    projects = new Set(a.projects.map((p) => p.id))
  if (ids.size !== a.nodes.length || projects.size !== a.projects.length)
    throw Error("Duplicate identity")
  for (const p of a.projects)
    if (
      !/^[\w-]+$/.test(p.id) ||
      !strings([p.id, p.title, p.lean]) ||
      (p.revision != null && typeof p.revision !== "string") ||
      !strings(p.modules)
    )
      throw Error("Invalid project")
  if (a.title != null && typeof a.title !== "string") throw Error("Invalid title")
  for (const c of a.comparisons ?? [])
    if (
      !strings([c.title, c.text]) ||
      !strings(c.ids) ||
      c.ids.length !== 2 ||
      c.ids[0] === c.ids[1] ||
      !c.ids.every((id) => ids.has(id))
    )
      throw Error("Invalid comparison")
  for (const n of a.nodes) {
    if (
      !strings([n.id, n.name, n.kind, n.module, n.signature, n.doc]) ||
      !/^[\w-]+\/.+$/u.test(n.id) ||
      !["theorem", "definition", "inductive", "opaque", "axiom"].includes(n.kind) ||
      (n.claim != null && typeof n.claim !== "string") ||
      (n.logic != null && !validLogic(n.logic)) ||
      !projects.has(n.id.split("/")[0]) ||
      !strings(n.axioms) ||
      !strings(n.external) ||
      !strings(n.type) ||
      !strings(n.body) ||
      !n.via ||
      typeof n.via !== "object" ||
      Array.isArray(n.via) ||
      !Object.values(n.via).every(strings) ||
      !Number.isInteger(n.start) ||
      !Number.isInteger(n.end) ||
      n.start < 1 ||
      n.end < n.start ||
      (n.source != null && typeof n.source !== "string")
    )
      throw Error("Invalid declaration")
    if (
      n.binders &&
      (!Array.isArray(n.binders) ||
        !n.binders.every((b) => strings([b.label, b.type]) && typeof b.hypothesis === "boolean"))
    )
      throw Error("Invalid binder")
    for (const [key, hops2] of Object.entries(n.via)) {
      if (
        !hops2.length ||
        hops2.some((h) => !h) ||
        !(key.startsWith("type:")
          ? n.type.includes(key.slice(5))
          : key.startsWith("body:") && n.body.includes(key.slice(5)))
      )
        throw Error("Helper path must explain an indexed reference")
    }
    if (n.mentions != null) {
      const text = n.source?.split("\n")
      if (
        !text ||
        !Array.isArray(n.mentions) ||
        n.mentions.some((m) => !Array.isArray(m) || !validMention(n, m, text[m[1] - n.start]))
      )
        throw Error("A source mention needs a direct reference and a valid range")
    }
    if (n.clauses != null) {
      const { binders, conclusions } = n.clauses
      const paired = n.logic?.op === "and" || n.logic?.op === "iff"
      if (
        !n.logic ||
        !Array.isArray(binders) ||
        binders.length !== n.binders?.length ||
        !Array.isArray(conclusions) ||
        conclusions.length !== (paired ? 2 : 1) ||
        [...binders, ...conclusions].some(
          (xs) => !strings(xs) || xs.some((k) => !n.type.includes(k) || n.via["type:" + k]),
        )
      )
        throw Error("Clause references must be direct indexed statement names")
    }
    if (n.url && (!/^https:\/\//.test(n.url) || typeof n.url !== "string"))
      throw Error("Source links must use HTTPS")
    for (const x of [...n.type, ...n.body])
      if (!ids.has(x) || x.split("/")[0] !== n.id.split("/")[0])
        throw Error("Unknown dependency or project mismatch " + x)
  }
  const stationIds = a.lines.flatMap((l) => l.stops.map((s) => s.id))
  if (new Set(stationIds).size !== stationIds.length)
    throw Error("Each station needs a unique declaration")
  const byId = new Map(a.nodes.map((x) => [x.id, x]))
  function checkReading(s) {
    if (s.reading != null) {
      const n = byId.get(s.id)
      const reading = s.reading
      const paired = n?.logic?.op === "and" || n?.logic?.op === "iff"
      if (
        !n?.logic ||
        !strings([reading.question]) ||
        !strings(reading.parts) ||
        !reading.question.trim() ||
        reading.parts.some((p) => !p.trim()) ||
        reading.parts.length !== (paired ? 2 : 1) ||
        (reading.given != null && typeof reading.given !== "string") ||
        !!reading.given !== !!n.binders?.some((b) => b.hypothesis)
      )
        throw Error("Reading does not match the exported claim at " + s.id)
    }
  }
  for (const s of a.notes ?? []) {
    if (!ids.has(s.id) || !strings([s.label, s.text])) throw Error("Invalid reading note")
    checkReading(s)
  }
  for (const tour of a.tours ?? []) {
    const q = tour.checkpoint
    if (
      q != null &&
      (!strings([q.question, q.explanation]) ||
        !strings(q.options) ||
        q.options.length < 2 ||
        !q.question.trim() ||
        !q.explanation.trim() ||
        q.options.some((o) => !o.trim()) ||
        new Set(q.options).size !== q.options.length ||
        !Number.isInteger(q.answer) ||
        q.answer < 0 ||
        q.answer >= q.options.length)
    )
      throw Error("Invalid checkpoint")
    if (!strings([tour.title, tour.intro]) || !Array.isArray(tour.steps) || !tour.steps.length)
      throw Error("Invalid tour")
    for (const [i, s] of tour.steps.entries()) {
      const n = byId.get(s.id)
      if (
        !a.lines.some((l) => l.stops.some((stop) => stop.id === s.id)) ||
        !n ||
        n.kind !== "theorem" ||
        typeof s.why !== "string" ||
        (i > 0 && !byId.get(tour.steps[i - 1].id).body.includes(s.id))
      )
        throw Error("Missing proof link in " + tour.title + " at " + s.id)
    }
  }
  if (new Set(a.lines.map((x) => x.code)).size !== a.lines.length)
    throw Error("Each line needs a unique code")
  for (const l of a.lines) {
    if (
      !l.code ||
      !strings([l.title, l.code, l.color]) ||
      !/^#[0-9a-f]{6}$/i.test(l.color) ||
      !Array.isArray(l.stops) ||
      !l.stops.length
    )
      throw Error("Invalid line")
    if (l.proof != null && typeof l.proof !== "boolean") throw Error("Invalid line kind")
    if (l.proof)
      for (const [i, s] of l.stops.entries()) {
        if (
          byId.get(s.id)?.kind !== "theorem" ||
          (i > 0 && !byId.get(l.stops[i - 1].id).body.includes(s.id))
        )
          throw Error("Invalid proof route " + l.title)
      }
    for (const s of l.stops) {
      checkReading(s)
      if (s.exercise) {
        const { title, rows } = s.exercise
        if (
          typeof title !== "string" ||
          (s.exercise.source != null && typeof s.exercise.source !== "string") ||
          (s.exercise.context != null && typeof s.exercise.context !== "string") ||
          !Array.isArray(rows) ||
          !rows.length ||
          rows.some(
            (r) =>
              !strings([r.result, r.choice, r.explanation]) ||
              typeof r.success !== "boolean" ||
              (r.trace != null && !validTrace(r.trace)) ||
              (r.application != null && typeof r.application !== "string") ||
              (r.connection != null && typeof r.connection !== "string") ||
              !strings(r.before ?? []) ||
              !strings(r.after ?? []),
          )
        )
          throw Error("Invalid exercise")
      }
      if (
        !ids.has(s.id) ||
        !strings([s.label, s.text]) ||
        (s.note != null && typeof s.note !== "string")
      )
        throw Error("Unknown stop or invalid guide " + s.id)
    }
  }
}
var Graph = class {
  constructor(data) {
    this.data = data
    validate(data)
    this.byId = new Map(data.nodes.map((n) => [n.id, n]))
    for (const n of data.notes ?? []) this.notes.set(n.id, n)
    for (const l of data.lines) for (const s of l.stops) this.stops.set(s.id, { stop: s, line: l })
    for (const n of data.nodes)
      for (const id of /* @__PURE__ */ new Set([...n.body, ...n.type])) {
        if (!this.incoming.has(id)) this.incoming.set(id, [])
        this.incoming.get(id).push(n.id)
      }
  }
  byId
  notes = /* @__PURE__ */ new Map()
  stops = /* @__PURE__ */ new Map()
  incoming = /* @__PURE__ */ new Map()
  get(id) {
    const d = this.byId.get(id)
    if (!d) throw Error("Unknown declaration " + id)
    return d
  }
  reading(id) {
    return this.stops.get(id)?.stop.reading ?? this.notes.get(id)?.reading
  }
  label(id) {
    return (
      this.stops.get(id)?.stop.label ?? this.notes.get(id)?.label ?? humanize(this.get(id).name)
    )
  }
  neighbors(id, mode = "proof") {
    const n = this.get(id)
    if (mode === "usedBy") return this.incoming.get(id) ?? []
    if (mode === "type") return n.type
    if (mode === "all")
      return [.../* @__PURE__ */ new Set([...this.neighbors(id), ...n.body, ...n.type])]
    return n.body.filter((k) => ["theorem", "axiom"].includes(this.get(k).kind))
  }
  /** Distances in displayed edges. A compressed helper chain counts as one. */
  distances(from, mode = "proof") {
    this.get(from)
    const q = [from],
      dist = /* @__PURE__ */ new Map([[from, 0]])
    for (let i = 0; i < q.length; i++)
      for (const n of this.neighbors(q[i], mode)) {
        if (dist.has(n)) continue
        dist.set(n, dist.get(q[i]) + 1)
        q.push(n)
      }
    return dist
  }
  /** Shortest path. Missing connections stay missing, including between projects. */
  path(from, to, mode = "proof") {
    const q = [from],
      prev = /* @__PURE__ */ new Map([[from, ""]])
    for (let i = 0; i < q.length; i++) {
      const x = q[i]
      if (x === to) {
        const path2 = []
        for (let k = x; k; k = prev.get(k)) path2.push(k)
        return path2.reverse()
      }
      for (const k of this.neighbors(x, mode))
        if (!prev.has(k)) {
          prev.set(k, x)
          q.push(k)
        }
    }
    return []
  }
  search(q) {
    const terms = q.toLowerCase().trim().split(/\s+/)
    return this.data.nodes
      .map((n) => {
        const title = (this.label(n.id) + " " + n.name).toLowerCase()
        const all =
          title +
          " " +
          (
            n.module +
            " " +
            n.doc +
            " " +
            (this.stops.get(n.id)?.stop.text ?? this.notes.get(n.id)?.text ?? "")
          ).toLowerCase()
        const score =
          terms.reduce(
            (s, t) => s + (title.includes(t) ? 10 : all.includes(t) ? 1 : -Infinity),
            0,
          ) + (this.stops.has(n.id) ? 3 : n.kind === "theorem" ? 1 : 0)
        return { n, score }
      })
      .filter((x) => x.score > -Infinity)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.n)
  }
}
function trie(g, root, mode = "proof", levels = 3, width = 7, limit = 45) {
  const first = { id: root, depth: 0, children: [], more: 0, repeated: false }
  const queue = [first],
    seen = /* @__PURE__ */ new Set([root])
  for (let i = 0; i < queue.length; i++) {
    const b = queue[i],
      kids = g.neighbors(b.id, mode)
    if (!b.repeated && b.depth < levels)
      for (const id of kids.slice(0, width)) {
        if (queue.length >= limit) break
        const next = { id, depth: b.depth + 1, children: [], more: 0, repeated: seen.has(id) }
        seen.add(id)
        b.children.push(next)
        queue.push(next)
      }
    b.more = kids.length - b.children.length
  }
  return first
}

// src/theme.ts
var storageKey = "proof-atlas.theme"
var light = {
  page: "#ebebeb",
  paper: "#ffffff",
  panel: "#ffffff",
  ink: "#111111",
  label: "#111111",
  secondary: "#5c5c5c",
  rule: "#d6d6d6",
  grid: "#ececec",
  soft: "#f3f3f3",
  raised: "#ffffff",
  accent: "#111111",
  inverse: "#ffffff",
  faint: "#d9d9d9",
  hover: "#eaeaea",
  link: "#124e98",
  good: "#116140",
  bad: "#9e3026",
  positive: "#e7f6ee",
  negative: "#fff0eb",
  violet: "#71489e",
  focus: "#155cba",
  scrim: "rgb(0 0 0 / 35%)",
  shadow: "0 1px 2px rgb(0 0 0 / 16%), 0 6px 18px rgb(0 0 0 / 10%)",
}
var dark = {
  page: "#000000",
  paper: "#0a0a0a",
  panel: "#0d0d0d",
  ink: "#ededed",
  label: "#ffffff",
  secondary: "#a8a8a8",
  rule: "#2b2b2b",
  grid: "#212121",
  soft: "#171717",
  raised: "#151515",
  accent: "#f2f2f2",
  inverse: "#000000",
  faint: "#333333",
  hover: "#262626",
  link: "#93baff",
  good: "#68db9d",
  bad: "#ff9d8c",
  positive: "#0c2c21",
  negative: "#371a19",
  violet: "#c4afff",
  focus: "#ffd300",
  scrim: "rgb(0 0 0 / 70%)",
  shadow: "0 1px 2px rgb(0 0 0 / 60%), 0 6px 18px rgb(0 0 0 / 50%)",
}
var schematic = {
  "#e4332a": "#ff5a50",
  "#1463cc": "#6f9bff",
  "#df8700": "#ffa32b",
  "#00866a": "#2fbf82",
  "#8250c7": "#b192f3",
  "#ce327f": "#ed72b2",
  "#008eab": "#36c4df",
  "#354878": "#eeeeee",
}
var swatches = Object.values(schematic)
for (const [i, c] of palette.entries()) schematic[c] = swatches[i]
function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
}
function luminance(hex) {
  return rgb(hex).reduce((sum, v, i) => {
    const n = v / 255
    return (
      sum + [0.2126, 0.7152, 0.0722][i] * (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
    )
  }, 0)
}
function blend(hex, dest, amount) {
  return (
    "#" +
    rgb(hex)
      .map((v) =>
        Math.round(v + (dest - v) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  )
}
function swatch(input, theme) {
  const darkMap = theme === "dark"
  const original = darkMap ? (schematic[input.toLowerCase()] ?? input) : input
  let fill = original
  for (let i = 1; i <= 20 && (darkMap ? luminance(fill) < 0.135 : luminance(fill) > 0.295); i++) {
    fill = blend(original, darkMap ? 255 : 0, i / 20)
  }
  return { fill, text: luminance(fill) > 0.179 ? "#000000" : "#ffffff" }
}
function route(color) {
  return "var(--r" + color.slice(1) + ", " + color + ")"
}
function onRoute(color) {
  return "var(--t" + color.slice(1) + ", #ffffff)"
}
function tokens(theme, lines) {
  const vars = { ...(theme === "dark" ? dark : light) }
  for (const c of /* @__PURE__ */ new Set([
    ...lines.map((l) => l.color),
    ...palette,
    "#192c4c",
    "#778699",
  ])) {
    const s = swatch(c, theme)
    vars["r" + c.slice(1)] = s.fill
    vars["t" + c.slice(1)] = s.text
  }
  return (
    "color-scheme:" +
    theme +
    ";" +
    Object.entries(vars)
      .map(([k, v]) => "--" + k + ":" + v + ";")
      .join("")
  )
}
function appearance(signal, change, initial) {
  const scheme = matchMedia("(prefers-color-scheme: dark)")
  let pref = initial ?? "system"
  try {
    const saved = localStorage.getItem(storageKey)
    if (!initial && (saved === "light" || saved === "dark")) pref = saved
  } catch {}
  const current = () => (pref === "system" ? (scheme.matches ? "dark" : "light") : pref)
  const refresh = () => change(current(), pref)
  scheme.addEventListener(
    "change",
    () => {
      if (pref === "system") refresh()
    },
    { signal },
  )
  function set(next) {
    pref = next
    try {
      if (!initial) {
        if (pref === "system") localStorage.removeItem(storageKey)
        else localStorage.setItem(storageKey, pref)
      }
    } catch {}
    refresh()
  }
  return { current, refresh, set, toggle: () => set(current() === "dark" ? "light" : "dark") }
}

// src/reader-style.ts
var reader = `
aside {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  border-left: 1px solid var(--rule);
  background: var(--panel);
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scroll-padding-top: 44px;
}
.panel,
.story {
  padding: var(--edge);
  overflow-wrap: anywhere;
}
.panel {
  padding-bottom: 32px;
}
.badge {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  flex: none;
  display: inline-grid;
  place-items: center;
  background: var(--active);
  font: bold 13px Arial;
  color: var(--on-active);
  text-align: center;
}
.legend .badge {
  width: 19px;
  height: 19px;
  font-size: 11px;
}
.route {
  display: flex;
  align-items: center;
  gap: 9px;
  line-height: 1.3;
  font-size: 14px;
  font-weight: 700;
  min-width: 0;
}
.allStops {
  color: var(--link);
  font-weight: 600;
}
button.route {
  text-align: left;
}
button.route:hover {
  color: var(--link);
}
button.route > svg {
  color: var(--secondary);
}
.dirStatus:empty {
  display: none;
}
.directory summary {
  position: relative;
  cursor: pointer;
  line-height: 28px;
}
.directory summary .badge {
  margin: 0 6px;
}
.directory summary small {
  float: right;
}
.directory small,
.directory button > span:first-child {
  color: var(--secondary);
  font-size: 12px;
  font-weight: 500;
}
.directory button {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) 20px;
  gap: 8px;
  text-align: left;
  align-items: center;
  padding: 9px 11px;
  width: 100%;
  line-height: 1.4;
  border-radius: 5px;
  font-size: 15px;
}
.directory button small {
  display: block;
  margin-top: 2px;
}
.directory button[aria-current] {
  box-shadow: inset 3px 0 var(--link);
  background: var(--soft);
}
.directory button:hover,
.directory button:focus-visible {
  background: var(--hover);
}
.directory button svg {
  color: var(--link);
}
@container (max-width:420px) {
  .directory summary small {
    float: none;
    margin-left: 9px;
  }
  .directory button {
    grid-template-columns: 23px minmax(0, 1fr) 16px;
    padding: 10px;
    font-size: 14px;
  }
}
.kicker {
  display: block;
  color: var(--secondary);
  font-size: 12px;
  font-weight: 400;
  margin-top: 1px;
}
.counter {
  font-size: 12.5px;
  font-weight: 550;
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.summary {
  font-size: 15.5px;
  line-height: 1.48;
  color: var(--ink);
  white-space: pre-line;
  text-wrap: pretty;
}
.boundary {
  padding: 1px 0 1px 10px;
  border-left: 3px solid var(--active);
  margin: 12px 0;
  font-size: 13.5px;
  line-height: 1.48;
}
.boundary b {
  font-weight: 650;
}
.cta,
.nextStep {
  background: var(--accent);
  color: var(--inverse);
  border-radius: var(--radius);
  font-size: 14px;
  padding: 10px 14px;
  min-height: 38px;
}
.cta {
  display: flex;
  justify-content: space-between;
  width: 100%;
  margin: 15px 0 3px;
  gap: 10px;
}
.cta:hover,
.nextStep:hover {
  opacity: 0.86;
}
.related {
  display: flex;
  gap: 5px 13px;
  flex-wrap: wrap;
  align-items: center;
  margin: 8px 0 10px;
}
.related button,
.inlineLink {
  color: var(--link);
  font-size: 13px;
  min-height: 30px;
  gap: 5px;
}
.related button:hover,
.inlineLink:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.tabs {
  position: sticky;
  top: 0;
  z-index: 2;
  background: var(--panel);
  border-bottom: 1px solid var(--rule);
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 4px;
  margin-top: 8px;
}
.tabs button {
  padding: 11px 0 10px;
  border-bottom: 3px solid transparent;
  font-size: 13px;
  color: var(--secondary);
  gap: 5px;
  white-space: nowrap;
}
.tabs button:hover {
  color: var(--ink);
}
.tabs button[aria-pressed='true'] {
  color: var(--ink);
  border-color: var(--ink);
}
.count {
  font-size: 11px;
  background: var(--soft);
  border-radius: 5px;
  min-width: 18px;
  padding: 2px 4px;
  text-align: center;
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
.row {
  display: flex;
  gap: 10px;
  border-bottom: 1px solid var(--rule);
  padding: 12px 3px;
  align-items: center;
  width: 100%;
  text-align: left;
  font-size: 14.5px;
  justify-content: flex-start;
  border-radius: 0;
}
.row:hover,
.row.linked,
.row.selected {
  background: var(--soft);
}
.row.selected {
  box-shadow: inset 3px 0 var(--accent);
}
.row div {
  flex: 1;
  min-width: 0;
}
.row small {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--secondary);
  margin-top: 4px;
}
.row > svg {
  color: var(--secondary);
}
.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 3px solid var(--active);
  display: inline-block;
  flex-shrink: 0;
}
.row.more .dot {
  border-style: dashed;
}
.row .edgeKind {
  display: inline-block;
  font-size: 11.5px;
  color: var(--secondary);
  font-weight: 500;
  margin-left: 4px;
}
.groupTitle {
  margin-top: 15px;
  font-size: 13px;
  font-weight: 600;
  color: var(--secondary);
}
.warning,
.warn {
  color: var(--bad);
  font-weight: 600;
}
.warning {
  background: var(--negative);
  border-left: 3px solid var(--bad);
  padding: 9px 10px;
  margin: 12px 0;
  font-size: 14px;
}
.meta {
  line-height: 1.55;
  font-size: 12.5px;
  color: var(--secondary);
  margin-top: 16px;
}
.meta button {
  text-align: left;
  line-height: 1.45;
}
.reference {
  margin: 8px 0 12px;
  background: var(--soft);
  border: 1px solid var(--rule);
  border-radius: 5px;
  padding: 0 11px;
}
.reference summary {
  font-weight: 500;
  font-size: 13px;
}
.reference .groupTitle {
  margin-top: 2px;
}
.reference ol {
  padding-left: 19px;
  margin: 6px 0;
}
.showMention {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  min-height: 38px;
  font-weight: 600;
  color: var(--link);
  margin-bottom: 6px;
}
.showMention:hover {
  text-decoration: underline;
}
.mentionHead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--rule);
}
.mentionHead code {
  display: block;
  color: var(--link);
  font-weight: 600;
}
.mentionHead small {
  color: var(--secondary);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.axiom {
  font-size: 13px;
  line-height: 1.45;
  margin: 6px 0 10px;
}
.axiom code {
  display: block;
  color: var(--ink);
}
.fullSource {
  white-space: normal;
}
.codeLine {
  display: block;
  position: relative;
  white-space: pre-wrap;
  min-height: 1.55em;
  padding-inline-start: var(--line-offset, 6ch);
}
.codeLine:before {
  content: attr(data-no);
  position: absolute;
  left: 0;
  top: 0;
  width: calc(var(--line-offset, 6ch) - 1.6ch);
  text-align: right;
  color: var(--secondary);
  user-select: none;
}
.codeLine:hover {
  background: var(--hover);
}
.declarationName {
  overflow-wrap: anywhere;
  color: var(--secondary);
  text-transform: none;
}
.reading h2 {
  font-size: 20px;
  line-height: 1.25;
  margin: 13px 0 7px;
  letter-spacing: -0.45px;
}
.reading .note {
  font-size: 13px;
}
.clause {
  background: var(--soft);
  border: 1px solid var(--rule);
  border-radius: 6px;
}
.clauseLinks {
  display: flex;
  gap: 3px 7px;
  flex-wrap: wrap;
  align-items: center;
  margin: 5px 0 11px;
}
.clauseLinks small {
  font-size: 12px;
  color: var(--secondary);
}
.clauseLinks button {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  max-width: 100%;
  min-height: 26px;
  font-size: 12px;
  color: var(--link);
  border-radius: 3px;
  padding: 2px 5px;
  background: var(--soft);
  text-align: left;
}
.clauseLinks button code {
  color: inherit;
  overflow-wrap: anywhere;
  font-size: 12px;
  white-space: normal;
}
.clauseLinks button:hover {
  box-shadow: inset 0 0 0 1px currentColor;
}
.clauseLinks:last-child {
  margin-bottom: 0;
}
.clause summary {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 6px 10px;
  padding: 12px;
  font-weight: 500;
  font-size: 14.5px;
  text-wrap: pretty;
}
.clause summary::-webkit-details-marker {
  display: none;
}
.clause summary:after {
  content: '+';
  font: 500 18px/1 monospace;
  grid-column: 2;
  grid-row: 1;
}
.clause[open] summary:after {
  content: '−';
}
.clause summary span:last-child {
  grid-column: 1/-1;
}
.clause summary:hover {
  text-decoration: none;
  background: var(--hover);
  border-radius: 5px;
}
.clause .exact {
  margin: 0 8px;
  padding: 5px 9px;
  background: var(--panel);
  border-radius: 4px;
  min-width: 0;
}
.clause .binding:last-child {
  border-bottom: 0;
}
.bridge {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-weight: 600;
  font-size: 13px;
  color: var(--secondary);
  min-height: 33px;
}
.bridge:before,
.bridge:after {
  content: '';
  height: 1px;
  flex: 1;
  background: var(--rule);
}
.shell .reading h2 {
  font-size: 22px;
}
.shell .clause {
  border-left: 3px solid var(--active);
}
@container (min-width:800px) {
  .shell .clause[open] {
    display: grid;
    grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.25fr);
    gap: 10px;
    align-items: start;
    padding: 9px;
  }
  .shell .clause[open] .exact {
    margin: 0;
  }
  .shell .clause summary {
    font-size: 16px;
  }
}
.quiz {
  margin-top: 19px;
  padding-top: 14px;
  border-top: 1px solid var(--rule);
}
.quiz h3 {
  font-size: 11.5px;
}
.answers {
  display: grid;
  gap: 7px;
}
.answers button {
  background: var(--panel);
  border: 1px solid var(--rule);
  padding: 9px 12px;
  min-height: 42px;
  border-radius: 6px;
  color: var(--ink);
  text-align: left;
  justify-content: flex-start;
  gap: 11px;
  font-weight: 500;
  font-size: 14px;
}
.answers b {
  font-size: 12px;
  width: 20px;
  display: inline-grid;
  place-items: center;
  flex: none;
}
.answers button:hover {
  border-color: var(--secondary);
}
.answers button.right {
  background: var(--positive);
  color: var(--good);
  border-color: currentColor;
}
.answers button.wrong {
  background: var(--negative);
  color: var(--bad);
  border-color: currentColor;
}
.quiz .feedback {
  font-size: 14px;
}
.source {
  padding-top: 15px;
}
code,
pre {
  font:
    12px/1.55 'SFMono-Regular',
    Consolas,
    monospace;
  font-variant-ligatures: none;
}
pre {
  padding: 12px;
  background: var(--soft);
  border-radius: var(--radius);
  max-height: 42vh;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  margin: 9px 0 15px;
  tab-size: 2;
}
summary {
  font-weight: 600;
  font-size: 14px;
  padding: 12px 0;
}
details {
  border-bottom: 1px solid var(--rule);
}
details[open] {
  padding-bottom: 11px;
}
details p {
  font-size: 14px;
  color: var(--secondary);
}
details .row:last-child {
  border-bottom: 0;
}
.binding {
  display: flex;
  gap: 8px;
  align-items: baseline;
  margin: 9px 0;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 6px;
}
.binding b {
  font-size: 13px;
  color: var(--link);
}
.logic {
  --ll: var(--link);
  margin-top: 9px;
  overflow-wrap: anywhere;
}
.logic.lvl1 {
  --ll: var(--good);
}
.logic.lvl2 {
  --ll: var(--violet);
}
.logic strong {
  font-size: 14px;
  line-height: 1.4;
  color: var(--ll);
  display: block;
  margin-bottom: 7px;
}
.logicBody {
  margin: 4px 0 12px 4px;
  padding: 0 0 0 13px;
  border-left: 3px solid var(--ll);
}
.logicBody > .literal,
.logicBody > .logic {
  position: relative;
}
.logicBody > .literal:before,
.logicBody > .logic:before {
  position: absolute;
  top: 9px;
  left: -19px;
  content: '';
  background: var(--panel);
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 2px solid var(--ink);
}
.literal,
.witness {
  display: block;
  background: var(--soft);
  padding: 9px;
  border-radius: 5px;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  margin: 7px 0;
}
.witness {
  background: none;
  color: var(--ll);
  padding: 0;
}
.junction {
  display: block;
  margin: 3px 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--ll);
  text-align: center;
}
.previewLogic {
  margin-top: 14px;
  max-height: 240px;
  overflow: auto;
}
.shell .claim .literal,
.shell .claim .binding code {
  font-size: 14px;
}
.shell .claim .binding {
  display: grid;
  grid-template-columns: 110px 1fr;
  gap: 12px;
}
.shell .fullSource {
  max-height: none;
  font-size: 13px;
  line-height: 1.6;
}
.shell .sourceTitle {
  text-wrap: balance;
}
.sourceLocation a {
  flex: none;
}
@media (max-width: 600px) {
  .sourceLocation {
    flex-wrap: wrap;
    gap: 5px;
  }
  .shell .sourceTitle {
    font-size: 20px;
  }
  .shell .fullSource {
    padding: 10px 9px 10px 6px;
    font-size: 12.5px;
  }
}
.shell pre.withMarks {
  max-height: min(45dvh, 460px);
  overflow: auto;
  border: 1px solid var(--rule);
}
.withMarks mark {
  background: var(--hover);
  color: var(--ink);
  border-bottom: 2px solid var(--link);
}
.withMarks mark[aria-current] {
  background: var(--link);
  color: var(--paper);
  outline: 1px solid var(--link);
  border-radius: 2px;
}
.shell .claim h3 {
  margin-top: 10px;
}
.illustration {
  margin: 16px 0 10px;
  padding: 14px;
  border: 1px solid var(--rule);
  border-radius: 8px;
  background: var(--soft);
}
.illustration small {
  color: var(--secondary);
}
.cells {
  display: flex;
  gap: 6px;
  align-items: center;
  margin: 10px 0;
  font: 600 15px/32px monospace;
}
.bank {
  flex: 1;
  min-width: 0;
}
.bank > div {
  display: flex;
  gap: 4px;
}
.bank small {
  display: block;
  font:
    500 12px/19px Arial,
    sans-serif;
  color: var(--secondary);
}
.cells > svg {
  margin-top: 18px;
}
.exerciseSource,
.connect {
  color: var(--link);
  font-size: 12px;
  text-align: left;
}
.connect {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  line-height: 1.45;
  font-weight: 600;
  border-top: 1px solid var(--rule);
  margin-top: 8px;
  padding-top: 8px;
  width: 100%;
  font-size: 13px;
}
.exerciseSource:hover,
.connect:hover span {
  text-decoration: underline;
}
.callTrace {
  padding: 8px 0;
  font-size: 13px;
}
.callTrace strong {
  font-size: 22px;
  font-variant-numeric: tabular-nums;
}
.spans {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.spans span {
  flex-basis: 0%;
  min-width: 60px;
  text-align: center;
  border-top: 6px solid var(--track);
  padding-top: 4px;
}
.stopMark {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 8px;
  color: var(--bad);
  font-weight: 700;
}
.application {
  padding: 9px 12px 12px;
  background: var(--soft);
  border-radius: 6px;
  margin-top: 14px;
  font-size: 13.5px;
}
.application button {
  color: var(--link);
  min-height: 28px;
}
.application .space {
  margin-bottom: 6px;
}
.cell {
  flex: 1;
  text-align: center;
  min-width: 0;
  background: var(--panel);
  border: 1px solid var(--rule);
  border-radius: 4px;
}
.cell.new,
.calc.ok {
  color: var(--good);
}
.cell.new {
  background: var(--positive);
  border-color: var(--good);
}
.cell.conflict {
  color: var(--bad);
  background: var(--negative);
  border-color: var(--bad);
  flex: 3;
  font: 600 12px/32px Arial;
}
.cell.blank {
  border-style: dashed;
  color: var(--secondary);
}
.illustration p {
  font-size: 13.5px;
  line-height: 1.45;
}
.calc {
  font-size: 18px;
  font-weight: 650;
  padding: 8px 0;
}
.options {
  display: flex;
  gap: 4px;
  margin: 11px 0 4px;
}
.options button {
  flex: 1;
  font-size: 13px;
  border-radius: 5px;
  background: var(--panel);
  border: 1px solid var(--rule);
  padding: 6px 2px;
  min-height: 33px;
}
.options button:hover {
  border-color: var(--secondary);
}
.options button[aria-pressed='true'] {
  color: var(--inverse);
  background: var(--accent);
  border-color: var(--accent);
}
.story {
  background: var(--soft);
  border-bottom: 1px solid var(--rule);
}
.story h2 {
  margin: 9px 0;
}
.story p {
  font-size: 15px;
  margin: 12px 0;
  line-height: 1.5;
}
.steps {
  display: flex;
  gap: 5px;
  margin: -5px 0;
}
.steps button {
  flex: 1;
  height: 24px;
  align-items: center;
}
.steps button::before {
  content: '';
  height: 5px;
  width: 100%;
  background: var(--faint);
  border-radius: 4px;
}
.steps .lit::before {
  background: var(--active);
}
.steps button:hover::before,
.steps button[aria-current='step']::before {
  height: 8px;
}
.story + .panel h1 {
  font-size: 24px;
  margin-top: 10px;
}
.dialog {
  position: absolute;
  inset: 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: min(8vh, 74px) 12px 20px;
  background: var(--scrim);
  z-index: 20;
}
.shell {
  background: var(--panel);
  box-shadow: var(--shadow);
  border-radius: 12px;
  width: min(625px, 100%);
  max-height: 100%;
  overflow: auto;
  padding: 22px 25px 27px;
  border: 1px solid var(--rule);
  overflow-wrap: anywhere;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.shell .closer {
  float: right;
  position: sticky;
  top: 0;
  margin-left: 12px;
  background: var(--panel);
  z-index: 3;
  border-radius: 50%;
}
.shell h2 {
  margin: 3px 0 9px;
}
.shell h3 {
  margin-top: 20px;
}
.shell p {
  color: var(--secondary);
  margin: 6px 0 13px;
}
.shell p strong {
  color: var(--ink);
}
.shell input[type='search'] {
  font-size: 17px;
  min-width: 0;
  flex: 1;
  border: 0;
  outline: 0;
  background: transparent;
  padding: 8px 5px;
}
.query {
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 2px solid var(--rule);
  margin-bottom: 10px;
}
.query:focus-within {
  border-color: var(--focus);
}
.shell .row {
  padding: 11px;
}
.filters,
.jsonIO {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 15px 0;
  flex-wrap: wrap;
}
.filters select {
  max-width: none;
  min-width: 0;
  flex: 1;
  text-overflow: ellipsis;
}
.filters select[aria-label='Module'] {
  flex: 1.8;
}
.filters select[aria-label='Axioms'] {
  flex: 1.2;
}
.filters {
  margin-bottom: 5px;
}
.results {
  margin-top: 8px;
}
.shell:has(.results) {
  width: min(770px, 100%);
}
.loadMore {
  margin-top: 14px;
  width: 100%;
  font-size: 14px;
}
.tourOption {
  width: 100%;
  text-align: left;
  display: flex;
  justify-content: space-between;
  padding: 14px 8px;
  border-top: 1px solid var(--rule);
}
.tourOption:hover,
.hop:hover > div,
.pathOptions button:hover {
  background: var(--hover);
}
.tourOption b {
  display: block;
  font-size: 17px;
  margin: 3px 0;
}
.tourOption small {
  display: block;
  color: var(--secondary);
  font-size: 14px;
}
.compareLink {
  min-height: 36px;
  text-align: left;
}
.pairControls,
.pairControls [role='group'] {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
}
.pairControls {
  gap: 8px;
  justify-content: space-between;
  margin: 12px 0 0;
  border-bottom: 1px solid var(--rule);
}
.pairControls [role='group'] {
  gap: 4px;
}
.pairControls button {
  min-height: 40px;
  font-size: 13px;
}
.pairControls [aria-pressed] {
  padding: 2px 8px;
  border-bottom: 3px solid transparent;
  font-weight: 600;
  color: var(--secondary);
}
.pairControls [aria-pressed]:hover {
  background: var(--hover);
}
.pairControls [aria-pressed='true'] {
  color: var(--ink);
  border-color: var(--ink);
}
.endpoints h3 small {
  color: var(--secondary);
  font-weight: 500;
  font-size: 13px;
  margin-left: 5px;
}
.pairFacts {
  color: var(--secondary);
  padding: 10px 0;
  font-size: 13px;
  border-block: 1px solid var(--rule);
  margin-bottom: 11px;
}
.missingProof {
  display: block;
  color: var(--bad);
}
.endpoints .binding {
  grid-template-columns: minmax(32px, 22%) 1fr;
}
.endpoints article pre {
  overflow-wrap: anywhere;
  max-height: none;
}
@media (max-width: 520px) {
  .pairControls [role='group'] {
    width: 100%;
    justify-content: space-between;
  }
  .pairControls [aria-pressed] {
    padding-inline: 2px;
  }
  .pairControls {
    gap: 0;
  }
  .endpoints article + article {
    border-top: 1px solid var(--rule);
  }
}
.endpoints {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
  gap: 20px;
}
.endpoints article {
  min-width: 0;
}
.build {
  margin: 19px 0;
  border-top: 1px solid var(--rule);
  padding-top: 14px;
}
.build h2 {
  font-size: 19px;
}
.revision {
  color: var(--secondary);
  display: flex;
  gap: 7px;
  font-size: 12px;
  margin: 5px 0;
}
.metrics,
.moduleHeader {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.moduleHeader {
  justify-content: space-between;
  font-size: 12px;
  color: var(--secondary);
  padding-top: 4px;
}
.evidenceScope {
  margin: 16px 0 22px;
  border-top: 1px solid var(--rule);
}
.evidenceScope details {
  border-bottom: 1px solid var(--rule);
}
.evidenceScope summary,
.firstLinks summary {
  padding-block: 9px;
  font-size: 14px;
}
.reachHeading {
  flex-wrap: wrap;
  gap: 10px;
}
.shell .reachHeading h3 {
  margin: 0;
}
.reachHeading select,
.reachFilters select {
  min-width: 0;
  max-width: 100%;
  font-size: 14px;
}
.reachSummary {
  font-size: 14px;
  font-weight: 400;
  margin-top: 18px;
}
.hops {
  padding: 6px 0;
  max-height: 280px;
  overflow: auto;
}
.hops button {
  display: grid;
  grid-template-columns: 70px 1fr 52px;
  width: 100%;
  gap: 12px;
  align-items: center;
  text-align: left;
  font-size: 14px;
  min-height: 34px;
  padding: 0 8px;
  border-radius: 4px;
}
.hops b {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.hops button:hover,
.hops button[aria-pressed='true'] {
  background: var(--soft);
  box-shadow: inset 3px 0 var(--link);
}
.hops button[aria-pressed='true'] span:first-child {
  color: var(--link);
  font-weight: bold;
}
.ruler,
.ruler i {
  height: 10px;
  border-radius: 2px;
  display: block;
  overflow: hidden;
}
.ruler {
  background: var(--soft);
}
.ruler i,
.reachKey span:nth-child(2)::before {
  background: var(--secondary);
}
.ruler i i,
.reachKey span::before {
  background: var(--link);
}
.reachKey,
.reachFound {
  display: flex;
  gap: 16px;
  color: var(--secondary);
  font-size: 13px;
  align-items: center;
}
.reachKey {
  justify-content: center;
  flex-wrap: wrap;
  margin: 4px 0 12px;
}
.reachKey span::before {
  content: '';
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 6px;
}
.firstLinks {
  border-block: 1px solid var(--rule);
}
.reachFilters {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 0 8px;
}
.reachFilters select {
  flex: 1;
}
.reachFilters button {
  flex: none;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  min-height: 34px;
  padding-inline: 10px;
}
.reachFilters button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--inverse);
}
.reachFound {
  min-height: 27px;
}
.destinations {
  max-height: clamp(170px, 30vh, 370px);
  overflow: auto;
  scrollbar-width: thin;
  margin-top: 5px;
  border: 1px solid var(--rule);
  border-radius: var(--radius);
}
.destinations > p {
  padding: 10px;
}
.destination:last-child {
  border-bottom: 0;
}
.destinations small:last-child {
  color: var(--link);
  white-space: normal;
}
.hops button:focus-visible,
.destinations button:focus-visible {
  outline-offset: -3px;
}
@container (min-width:900px) {
  .reach {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    column-gap: 26px;
    margin: 8px 0 18px;
  }
  .reach > p {
    grid-column: 1/-1;
  }
  .reachList .reachFilters {
    margin-top: 6px;
  }
  .reachList .note {
    margin-bottom: 0;
  }
  .reachList .destinations {
    max-height: clamp(180px, 29cqh, 420px);
  }
  .reachHeading {
    padding-bottom: 6px;
    border-bottom: 1px solid var(--rule);
  }
  .reachHeading h3 {
    font-size: 12px;
  }
}
.moduleEntry {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 6px 10px;
  width: 100%;
  font-size: 13px;
  text-align: left;
  padding: 9px 0;
}
.moduleEntry > span:nth-child(2) {
  color: var(--secondary);
  font-variant-numeric: tabular-nums;
}
.moduleEntry i {
  grid-column: 1/-1;
  background: var(--faint);
  display: block;
  height: 5px;
}
.moduleEntry i i {
  background: var(--accent);
}
.moduleEntry:hover {
  color: var(--link);
}
.moduleEntry:hover i i {
  background: var(--link);
}
.plan {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 14px 0;
}
.plan select {
  flex: 1;
}
.planline {
  margin-top: 14px;
  padding-left: 4px;
}
.hop {
  display: flex;
  align-items: stretch;
  width: 100%;
  text-align: left;
  gap: 16px;
  justify-content: flex-start;
}
.hop > .barline {
  position: relative;
  flex: 0 0 18px;
}
.barline:before {
  content: '';
  position: absolute;
  left: 6px;
  top: 0;
  bottom: 0;
  width: 6px;
  background: var(--line);
}
.hop:first-child .barline:before {
  top: 17px;
}
.hop:last-child .barline:before {
  bottom: calc(100% - 17px);
}
.barline:after {
  content: '';
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--panel);
  border: 3px solid var(--ink);
  position: absolute;
  top: 9px;
  left: 0;
}
.hop > div {
  min-width: 0;
  overflow-wrap: anywhere;
  padding: 6px 0 14px;
  flex: 1;
}
.hop p {
  margin: 4px 0;
  font-size: 14px;
  font-weight: 400;
}
.hop > svg {
  margin-top: 9px;
}
.pathOptions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pathOptions button {
  font-size: 13px;
  padding: 8px 10px;
  background: var(--soft);
  border-radius: 6px;
}
@container (max-width:850px) {
  .panel,
  .story {
    padding: 16px;
  }
  .tabs button {
    font-size: 12px;
  }
}
@container (max-width:740px) {
  aside {
    height: 39%;
    border-top: 1px solid var(--rule);
    border-left: none;
    scroll-padding-top: 82px;
  }
  main.full aside {
    height: 82%;
  }
  .space.mobile {
    position: sticky;
    top: 0;
    z-index: 4;
    padding: 0 15px;
    min-height: 36px;
    background: var(--panel);
  }
  .space.mobile button {
    flex-shrink: 0;
    min-height: 34px;
  }
  .space.mobile .sheetTitle {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    display: none;
    font-size: 13px;
  }
  aside.scrolled .mobile .sheetTitle {
    display: block;
  }
  main:not(.full) .mobile .sheetBack {
    display: none;
  }
  main.full .mobile [data-act='sheet'] svg {
    transform: rotate(180deg);
  }
  .tabs {
    top: 35px;
  }
  .mobile + .panel {
    padding-top: 3px;
  }
  .panel {
    padding: 14px 17px 32px;
  }
  .panel h1 {
    font-size: 25px;
    margin: 10px 0 6px;
  }
  .summary {
    font-size: 15px;
  }
  .cells {
    gap: 4px;
  }
  .cell.conflict {
    font-size: 11px;
  }
  .dialog {
    padding-top: 12px;
    padding-bottom: 12px;
  }
  .shell {
    padding: 15px;
  }
  .shell .claim .binding {
    display: block;
  }
  .shell .claim .binding code,
  .shell .claim .literal {
    font-size: 12px;
    display: block;
  }
  .story {
    padding: 6px 16px 14px;
  }
  .story h2 {
    font-size: 19px;
    margin: 5px 0;
  }
  .story p {
    font-size: 14px;
    margin: 8px 0;
  }
}
@container (max-width:550px) {
  .filters select[aria-label='Module'] {
    flex: 1 0 100%;
    order: 3;
    width: 100%;
  }
  .shell input[type='search'] {
    font-size: 16px;
  }
}
`

// src/style.ts
var font =
  '"Johnston100","New Johnston","Gill Sans Nova","Gill Sans",Cabin,"Trebuchet MS",Arial,sans-serif'
var mapStyle = `
.diagram {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  font-family: ${font};
}
.label {
  font-size: 16.4px;
  letter-spacing: -0.3px;
  font-weight: 600;
  fill: var(--label);
  stroke: var(--paper);
  stroke-width: 5;
  stroke-linejoin: round;
  paint-order: stroke;
}
.key {
  font: 700 15px Arial;
}
.station,
.waypoint {
  cursor: pointer;
  outline: none;
}
.station:hover .label,
.station:focus-visible .label,
.station.linked .label,
.station.active .label {
  font-weight: 800;
  fill: var(--label);
  text-decoration: underline;
  text-underline-offset: 3.5px;
}
.station:focus-visible > circle:first-of-type,
.waypoint:focus-visible circle {
  stroke: var(--focus);
  stroke-width: 4;
}
.station.linked .paper > rect,
.station:focus-visible .paper > rect {
  stroke-width: 4;
}
.station:focus-visible .paper > rect {
  stroke: var(--focus);
}
.dialTitle {
  fill: var(--ink);
  font-size: 29px;
  font-weight: 700;
  letter-spacing: -1.5px;
}
.core,
.dialSub {
  font-size: 10px;
  letter-spacing: 2px;
  font-weight: 700;
}
.dialSub {
  fill: var(--secondary);
}
.branchLabel {
  font-size: 15px;
  font-weight: 700;
}
.smallLabel {
  font-size: 10.8px;
  font-family: monospace;
}
.itinerary .station:hover .routeCard,
.itinerary .station:focus-visible .routeCard {
  stroke: var(--focus);
  stroke-width: 3;
}
.itinerary .station:focus-visible > circle:first-of-type {
  stroke: var(--focus);
}
.tourMap .tracks,
.tourMap .station:not(.onRoute) {
  opacity: 0.13;
  pointer-events: none;
}
.tourMap .station.onRoute circle,
.tourMap .station.onRoute .key {
  visibility: hidden;
}
.tourMap .dial {
  opacity: 0.22;
}
.more {
  font: 700 12px Arial;
}
`
var css =
  mapStyle +
  reader +
  `
:host {
  container-type: size;
  display: block;
  height: 100%;
}
*,
*::before,
*::after {
  box-sizing: border-box;
}
.app {
  position: relative;
  font: 15px/1.45 ${font};
  background: var(--page);
  color: var(--ink);
  width: 100%;
  height: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 60px minmax(0, 1fr);
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
  --edge: clamp(14px, 1.6cqw, 28px);
  --radius: 6px;
  --chrome: #000;
}
button,
input,
select {
  font: inherit;
  color: inherit;
}
button,
select,
a,
summary {
  cursor: pointer;
  touch-action: manipulation;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  background: none;
  border: none;
  padding: 0;
  font-weight: 600;
  line-height: 1.25;
}
a {
  color: var(--link);
  text-decoration: none;
  font-weight: 600;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
a:hover,
summary:hover,
.tiny:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
svg {
  flex: none;
}
:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}
[data-act='theme'],
header {
  --focus: #ffd300;
}
[hidden] {
  display: none !important;
}
h1,
h2,
h3,
p {
  margin: 0;
}
h1 {
  font-size: clamp(25px, 2.1cqw, 34px);
  font-weight: 700;
  letter-spacing: -0.95px;
  line-height: 1.12;
  margin: 17px 0 8px;
  text-wrap: balance;
}
h2 {
  font-size: 23px;
  letter-spacing: -0.55px;
  line-height: 1.18;
}
h3,
.caps {
  font-size: 11px;
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: 1.2px;
  color: var(--secondary);
}
small {
  font-size: 12px;
  font-weight: 400;
}
.space {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.spacer {
  flex: 1;
}
.tiny {
  font-size: 13px;
  color: var(--secondary);
}
.note {
  font-size: 14px;
  line-height: 1.5;
  color: var(--secondary);
  margin: 10px 0;
}
.note strong {
  color: var(--ink);
}
.round,
.back,
.play,
.controls,
.toggle {
  background: var(--panel);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  font-size: 13.5px;
  display: inline-flex;
  align-items: center;
}
.round {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  flex-shrink: 0;
}
.back,
.play {
  min-height: 36px;
  padding: 7px 11px;
}
.round:hover,
.back:hover,
.play:hover,
.controls button:hover,
.toggle button:hover,
summary:hover {
  background: var(--soft);
}
.live,
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(100%);
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  gap: 14px;
  background: var(--chrome);
  color: #fff;
  padding: 0 var(--edge);
  border-bottom: 1px solid #333;
  position: relative;
  z-index: 4;
}
.brand {
  font-size: 21px;
  letter-spacing: -0.65px;
  gap: 9px;
  white-space: nowrap;
  font-weight: 700;
}
.brand svg {
  width: 33px;
  height: 33px;
}
.project {
  display: flex;
  align-items: center;
  gap: 11px;
  text-align: left;
  color: #eee;
  padding: 0 0 0 16px;
  border-left: 1px solid #555;
  font-size: 14px;
  font-weight: 500;
  min-width: 0;
}
.project > span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.project small {
  color: #c4c4c4;
  border-bottom: 1px dashed #808080;
  padding-bottom: 2px;
  white-space: nowrap;
}
.project:hover small {
  color: white;
  border-color: white;
}
header .tool,
header .find {
  min-height: 36px;
  min-width: 36px;
  padding: 7px 9px;
  font-size: 14px;
  font-weight: 500;
  color: #fff;
  border-radius: 5px;
}
header .tool:hover {
  background: #303030;
}
header .find {
  width: min(23cqw, 308px);
  padding: 0 10px;
  gap: 9px;
  color: #d6d6d6;
  border: 1px solid #454545;
  background: #171717;
  white-space: nowrap;
}
header .find:hover {
  border-color: #999;
  color: #fff;
}
header .theme {
  border: 1px solid #6f6f6f;
  min-width: 106px;
  padding-inline: 11px;
}
kbd {
  border: 1px solid #666;
  border-radius: 4px;
  min-width: 20px;
  font: 12px/18px monospace;
}
main {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) clamp(357px, 29cqw, 455px);
  min-height: 0;
}
.map {
  background: var(--paper);
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.bar,
.foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 var(--edge);
  gap: 8px;
  z-index: 1;
}
.bar {
  background: var(--panel);
  border-bottom: 1px solid var(--rule);
  min-height: 57px;
}
.modes {
  display: flex;
  align-items: stretch;
  gap: 21px;
  align-self: stretch;
  min-width: 0;
}
.modes button,
.modes b {
  font-size: 14px;
  color: var(--secondary);
  border-bottom: 3px solid transparent;
  padding-top: 3px;
  white-space: nowrap;
  display: flex;
  align-items: center;
  gap: 7px;
}
.modes button[aria-pressed='true'],
.modes b {
  color: var(--ink);
  border-color: var(--ink);
}
.modes button:hover {
  color: var(--ink);
}
.toggle,
.controls {
  padding: 2px;
  gap: 2px;
}
.toggle button,
.controls button {
  border-radius: 4px;
  padding: 7px 10px;
  min-height: 31px;
  font-size: 13px;
  font-weight: 500;
  gap: 6px;
}
.toggle button[aria-pressed='true'] {
  background: var(--accent);
  color: var(--inverse);
  font-weight: 600;
}
.controls button {
  padding: 5px;
  width: 33px;
}
.controls {
  position: relative;
}
.controls [data-act='fit'] {
  position: relative;
}
.offscreen {
  position: absolute;
  top: -6px;
  right: -4px;
  min-width: 16px;
  padding: 0 3px;
  border-radius: 9px;
  font-size: 10px;
  line-height: 16px;
  font-weight: 700;
  color: var(--panel);
  background: var(--link);
  pointer-events: none;
}
.finder {
  display: none;
  pointer-events: none;
  position: absolute;
  z-index: 2;
  bottom: calc(100% + 12px);
  right: 0;
  border: 1px solid var(--rule);
  background: var(--panel);
  border-radius: var(--radius);
  padding: 7px 10px;
  box-shadow: var(--shadow);
  font-size: 12px;
  white-space: nowrap;
  color: var(--ink);
  text-align: center;
}
.finder svg {
  display: block;
  margin: 0 auto 4px;
}
.controls button[data-act='fit']:is(:hover, :focus-visible) + .finder,
.map:has(.stage.drag) .finder {
  display: block;
}
.controls i {
  border-left: 1px solid var(--rule);
  height: 19px;
}
.controls output {
  padding: 2px 4px;
  min-width: 44px;
  text-align: center;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.context {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 13px;
  line-height: 1.36;
  padding: 10px var(--edge) 2px;
  color: var(--secondary);
}
.context strong {
  color: var(--ink);
}
.context button {
  color: var(--link);
  white-space: nowrap;
  font-size: 13px;
  min-height: 24px;
}
.context button:hover {
  text-decoration: underline;
}
.context .blurb {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: clip;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  outline-offset: -4px;
}
.layer {
  position: absolute;
  inset: 0;
}
.stage.drag {
  cursor: grabbing;
}
.foot {
  padding-block: 7px 13px;
  gap: 12px;
}
.play {
  padding-inline: 13px;
  min-height: 37px;
  flex: none;
}
.play svg {
  color: var(--active);
}
.foot .tiny {
  text-align: center;
  font-size: 12.5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mapHint.inspecting {
  color: var(--ink);
  font-weight: 600;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 5px 13px;
  padding: 10px var(--edge);
  border-top: 1px solid var(--rule);
  background: var(--panel);
  min-height: 56px;
}
.legend button {
  font-size: 13px;
  gap: 5px;
  min-height: 32px;
  white-space: nowrap;
  border-radius: 4px;
  padding: 2px 4px;
}
.legend button:hover {
  background: var(--soft);
}
.legend button[aria-pressed='true'] {
  background: var(--hover);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.legend .muted {
  color: var(--secondary);
}
.legend .muted .badge {
  opacity: 0.62;
}
.swatch {
  width: 22px;
  height: 5px;
  display: inline-block;
  border-radius: 4px;
  flex: none;
}
.keynote {
  display: flex;
  gap: 15px;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: var(--secondary);
}
.keynote > span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.keynote b {
  font-size: 12px;
  line-height: 18px;
  padding: 0 4px;
  min-width: 19px;
  border-radius: 4px;
  background: var(--soft);
  color: var(--ink);
}
.keynote i {
  width: 23px;
  border-bottom: 3px solid var(--ink);
}
.keynote i.dashed {
  border-bottom-style: dashed;
}
nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 12px var(--edge) 0;
  font-size: 13px;
}
select {
  background: var(--panel);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  padding: 7px;
  min-height: 34px;
  max-width: 200px;
  font-size: 13px;
}
.path {
  display: flex;
  align-items: center;
  min-width: 0;
  overflow-x: auto;
  white-space: nowrap;
  gap: 5px;
  scrollbar-width: thin;
}
.path button {
  color: var(--link);
  flex-shrink: 0;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  display: inline-block;
  padding: 4px;
}
.path button:hover {
  text-decoration: underline;
}
.path b {
  padding-right: 6px;
  max-width: 240px;
  text-overflow: ellipsis;
  overflow: hidden;
}
.station,
.track {
  transition: opacity 0.16s;
}
.diagram .station.quiet {
  opacity: 0.27;
}
.diagram .track.quiet {
  opacity: 0.16;
}
.diagram:not(.compact) .shortLabel,
.diagram.compact .station > .label {
  display: none;
}
.diagram.compact .station > .shortLabel {
  display: block;
  font-size: 29px;
  /* Match the measured caption. Heavier faces can expand over nearby stops. */
  font-weight: 600;
  stroke-width: 7;
  letter-spacing: -0.8px;
}
.diagram.compact .waypoint text {
  font-size: 21px;
}
.diagram.compact .waypoint circle {
  r: 21px;
}
.diagram.compact .waypoint.activeStep circle {
  r: 25px;
}
.diagram.compact .station:not(.active):not(.onRoute) {
  opacity: 0.73;
}
.diagram.compact.tourMap .station:not(.onRoute) {
  opacity: 0.13;
}
@media (prefers-reduced-motion: reduce) {
  *,
  *::after,
  *::before {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
@container (min-width:741px) {
  .mobile {
    display: none;
  }
}
@container (max-width:1270px) {
  .legend {
    gap: 5px 6px;
  }
  .foot .tiny {
    font-size: 12px;
  }
  .project small {
    display: none;
  }
  .modes {
    gap: 14px;
  }
}
@container (max-width:1110px) {
  header {
    gap: 10px;
  }
  .project {
    font-size: 13px;
  }
  .app {
    grid-template-rows: 55px minmax(0, 1fr);
  }
  .toggle button {
    padding-inline: 8px;
  }
  .legend {
    padding: 6px 9px;
    gap: 3px 7px;
  }
  .legend button {
    font-size: 12px;
  }
  .bar {
    min-height: 52px;
  }
  .modes button,
  .modes b {
    font-size: 13px;
  }
  .controls output {
    display: none;
  }
  header .theme {
    min-width: 36px;
  }
  header .theme span {
    display: none;
  }
}
@container (max-width:960px) {
  .toggle button svg,
  .modes svg,
  .project span,
  .foot .tiny {
    display: none;
  }
  .project {
    border: none;
    padding: 0;
  }
  .project small {
    display: inline;
  }
  .modes {
    gap: 12px;
  }
  main {
    grid-template-columns: minmax(0, 1fr) 330px;
  }
  .keynote {
    gap: 8px;
    font-size: 12px;
  }
  .context {
    font-size: 12px;
  }
  .bar {
    gap: 6px;
    padding-inline: 12px;
  }
  .toggle button {
    font-size: 12px;
    padding-inline: 6px;
  }
  .legend {
    justify-content: flex-start;
    flex-wrap: nowrap;
    overflow: auto;
    scrollbar-width: thin;
    min-height: 46px;
  }
  .legend button {
    flex-shrink: 0;
  }
  .legend:has(.keynote) {
    justify-content: center;
  }
  nav {
    gap: 6px;
  }
  nav select {
    flex: 1;
    min-width: 0;
  }
  nav .path {
    flex-basis: 100%;
  }
  .path:empty {
    display: none;
  }
}
@container (max-width:810px) {
  .modes button,
  .modes b {
    font-size: 12px;
  }
  header {
    gap: 5px;
  }
  .modes {
    gap: 9px;
  }
  .bar {
    padding-inline: 9px;
  }
}
@container (max-width:740px) {
  .app {
    --edge: 12px;
    grid-template-rows: 52px minmax(0, 1fr);
  }
  .brand {
    font-size: 18px;
    gap: 6px;
    letter-spacing: -0.5px;
  }
  .brand svg {
    width: 29px;
    height: 29px;
  }
  header {
    gap: 5px;
  }
  header .tool {
    padding-inline: 7px;
  }
  header .find {
    width: 172px;
    justify-content: flex-start;
  }
  header .find kbd,
  header .find .spacer,
  header .tours span {
    display: none;
  }
  .project small {
    display: none;
  }
  header .project {
    padding: 6px;
    min-width: 32px;
    justify-content: center;
  }
  main {
    display: flex;
    flex-direction: column;
  }
  .map {
    flex: 1;
  }
  .bar {
    min-height: 47px;
  }
  .modes {
    gap: 14px;
  }
  .modes button,
  .modes b {
    font-size: 13px;
  }
  .toggle button {
    min-height: 29px;
    padding: 5px 8px;
  }
  .context {
    padding: 5px 10px 0;
    gap: 4px;
  }
  .context svg {
    display: none;
  }
  .legend {
    padding: 5px 9px;
    min-height: 44px;
    scrollbar-width: none;
    gap: 8px;
  }
  .foot {
    padding: 4px 10px 8px;
  }
  .controls button {
    width: 31px;
    min-height: 29px;
  }
  .play {
    font-size: 13px;
    padding: 7px 10px;
    min-height: 35px;
  }
  .keynote {
    font-size: 11.5px;
    gap: 4px 9px;
  }
  nav {
    padding: 6px 9px 0;
  }
  nav select {
    font-size: 12px;
    padding: 5px;
    min-height: 32px;
  }
  nav select:first-of-type {
    flex: 1.4;
  }
  nav .path {
    display: none;
  }
  .tiny {
    font-size: 12px;
  }
  main.full .legend,
  main.full .bar,
  main.full nav,
  main.full .context,
  main.full .foot {
    display: none;
  }
}
@container (max-width:550px) {
  header .find {
    width: 36px;
    justify-content: center;
    padding: 0;
  }
  header .find span {
    display: none;
  }
  header .theme {
    border: none;
  }
  .bar .toggle button {
    padding: 5px 6px;
  }
  .modes {
    gap: 11px;
  }
  .modes button,
  .modes b {
    font-size: 12px;
  }
}
@container (max-width:420px) {
  .bar .toggle:has(button:nth-child(3)) button[data-layout] {
    width: 32px;
  }
  .bar .toggle:has(button:nth-child(3)) button svg {
    display: block;
  }
  .bar .toggle:has(button:nth-child(3)) span {
    display: none;
  }
  header {
    gap: 2px;
    padding-inline: 8px;
  }
}
@container (max-width:355px) {
  header .project {
    display: none;
  }
  .modes {
    gap: 8px;
  }
  .bar {
    padding-inline: 7px;
  }
  .app {
    --edge: 10px;
  }
  .controls button {
    width: 28px;
  }
  .bar .toggle button {
    padding-inline: 5px;
  }
}
@container (max-height:610px) {
  .app {
    grid-template-rows: 44px minmax(0, 1fr);
  }
  .bar {
    min-height: 41px;
  }
  nav {
    padding: 4px 8px 0;
  }
  nav select {
    min-height: 30px;
    font-size: 12px;
    padding: 4px;
  }
  .context {
    padding: 3px 9px 0;
    font-size: 12px;
  }
  .foot {
    padding: 3px 9px;
    gap: 6px;
  }
  .play,
  .controls button {
    min-height: 32px;
  }
  .legend {
    padding: 2px 7px;
    min-height: 36px;
    flex-wrap: nowrap;
    overflow: auto;
    justify-content: flex-start;
    scrollbar-width: none;
  }
  .legend button {
    flex-shrink: 0;
  }
  .legend:has(.keynote) {
    justify-content: center;
  }
}
@container (max-height:520px) and (min-width:590px) and (max-width:960px) {
  main {
    display: grid;
    grid-template-columns: minmax(0, 1fr) clamp(280px, 44cqw, 342px);
  }
  main aside,
  main.full aside {
    height: auto;
    border-top: 0;
    border-left: 1px solid var(--rule);
    scroll-padding-top: 46px;
  }
  .space.mobile {
    display: none;
  }
  .tabs {
    top: 0;
  }
  main.full .legend,
  main.full .bar,
  main.full .context,
  main.full nav,
  main.full .foot {
    display: flex;
  }
  .bar {
    padding-inline: 7px;
  }
  .bar .toggle button {
    padding: 5px;
  }
  .bar .toggle:has(button:nth-child(3)) button[data-layout] {
    width: 32px;
  }
  .bar .toggle:has(button:nth-child(3)) button svg {
    display: block;
  }
  .bar .toggle:has(button:nth-child(3)) span {
    display: none;
  }
  .modes {
    gap: 9px;
  }
  .modes button,
  .modes b {
    font-size: 12px;
  }
  .context {
    font-size: 11.5px;
  }
  .panel,
  .story {
    padding: 12px;
  }
  .cell {
    min-width: 0;
  }
  .controls button {
    width: 29px;
  }
  .play {
    padding-inline: 8px;
    font-size: 12px;
  }
}
@container (max-height:520px) and (max-width:589px) {
  main:not(.full) aside {
    height: 29%;
  }
  main.full aside {
    height: 87%;
  }
}
`

// src/labels.ts
var context
function canvas() {
  return (context ??= document.createElement("canvas").getContext("2d"))
}
var segmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(void 0, { granularity: "grapheme" })
    : void 0
function fitText(text, width, face, keepEnd = false) {
  const ctx = canvas()
  ctx.font = face
  if (ctx.measureText(text).width <= width) return text
  const chars = segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text)
  function shorten2(n) {
    const tail = keepEnd ? Math.floor(n * 0.6) : 0
    return (
      chars
        .slice(0, n - tail)
        .join("")
        .trimEnd() +
      "…" +
      (tail ? chars.slice(-tail).join("") : "")
    )
  }
  let lo = 0,
    hi = chars.length
  while (hi - lo > 1) {
    const mid = Math.floor((hi + lo) / 2)
    if (ctx.measureText(shorten2(mid)).width <= width) lo = mid
    else hi = mid
  }
  return shorten2(lo)
}
function coreLabel(text) {
  const face = "700 16px " + font
  const ctx = canvas()
  ctx.font = face
  const width = (s) => ctx.measureText(s).width
  if (width(text) <= 128) return [text, ""]
  let best = Infinity,
    split2 = 0
  for (let i = 1; i < text.length; i++) {
    if (text[i] !== " ") continue
    const w = Math.max(width(text.slice(0, i)), width(text.slice(i + 1)))
    if (w < best) {
      best = w
      split2 = i
    }
  }
  return split2
    ? [fitText(text.slice(0, split2), 128, face), fitText(text.slice(split2 + 1), 118, face)]
    : [fitText(text, 128, face, true), ""]
}
var hit = (a, b, margin = 0) =>
  a.left < b.right + margin &&
  a.right + margin > b.left &&
  a.top < b.bottom + margin &&
  a.bottom + margin > b.top
var rect = (p, dx, dy = dx) => ({
  left: p.x - dx,
  right: p.x + dx,
  top: p.y - dy,
  bottom: p.y + dy,
})
function overlap(a, b) {
  return (
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  )
}
var candidates = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
]
function split(label) {
  const words = label.split(" ")
  const variants = [[label]]
  if (label.length > 8 && words.length > 1) {
    const k = words.length === 2 ? 1 : words[0].length < words.at(-1).length ? 2 : 1
    variants.push([words.slice(0, k).join(" "), words.slice(k).join(" ")])
  }
  return variants
}
function captions(d, size = 16.4, reserved = []) {
  const context3 = canvas()
  context3.font = "600 " + size + "px " + font
  const blocks = d.stations.map((s) => rect(s, s.focus ? 78 : s.code ? 19 : 13))
  for (const point of reserved) blocks.push(rect(point, 13))
  if (d.dial) blocks.push(rect({ x: 510, y: 380 }, 72, 70))
  const tracks = []
  for (const t of d.tracks) {
    for (let i = 1; i < t.points.length; i++) {
      const a = t.points[i - 1],
        b = t.points[i],
        steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8)
      for (let j = 0; j < steps; j++)
        tracks.push(
          rect({ x: a.x + ((b.x - a.x) * j) / steps, y: a.y + ((b.y - a.y) * j) / steps }, 6),
        )
    }
  }
  const all = d.stations.map((s, i) => {
    const opts = []
    const p = { x: Math.sign(s.dx ?? 0), y: Math.sign(s.dy ?? 0) }
    const proximity = (b) => hit(rect(s, 240, 100), b)
    const near = tracks.filter(proximity)
    const caption = fitText(s.label, size * 11.5, context3.font)
    for (const parts of split(caption + (s.repeat ? " R" : s.more ? " +" + s.more : ""))) {
      const width = Math.max(...parts.map((t) => context3.measureText(t).width)) + 3,
        height = (size + 0.6) * parts.length
      for (const [u, v] of candidates) {
        const axis = u * v === 0
        for (const extra of size <= 20 && axis ? [0, 9, 16] : [0])
          for (const shift of axis ? [0, -0.22, 0.22, -0.38, 0.38] : [0]) {
            const dx =
                u * (size > 20 ? 26 : axis ? 17 + extra : 12) +
                (s.code ? 6 * u : 0) +
                (u ? 0 : width * shift),
              dy =
                v * ((size > 20 ? 24 : axis ? 15 + extra : 10) + height / 2 + (s.code ? 6 : 0)) +
                (v ? 0 : height * shift)
            const bounds = rect(
              { x: s.x + dx + (u * width) / 2, y: s.y + dy },
              width / 2,
              height / 2,
            )
            let penalty =
              extra * 2.2 +
              Math.abs(shift) * 27 +
              (axis ? 0 : 4) +
              (p.x === u && p.y === v ? 0 : 6) +
              (parts.length - 1) * 11
            if (
              bounds.left < 9 ||
              bounds.right > d.width - 9 ||
              bounds.top < 6 ||
              bounds.bottom > d.height - 6
            )
              penalty += 1e4
            for (const [k, block] of blocks.entries())
              if (i !== k && hit(bounds, block, 2)) {
                penalty += 3e3 + overlap(bounds, block)
                if (size > 20 && hit(bounds, block, -8)) penalty += 6500
              }
            for (const track of near) penalty += overlap(track, bounds) * 0.44
            opts.push({
              dx,
              dy,
              anchor: u < 0 ? "end" : u > 0 ? "start" : "middle",
              parts,
              bounds,
              penalty,
            })
          }
      }
    }
    return opts.sort((a, b) => a.penalty - b.penalty)
  })
  const chosen = all.map((opts) => opts[0])
  for (let round = 0; round < 5; round++) {
    for (const [i, opts] of all.entries()) {
      let best = Infinity
      for (const c of opts) {
        if (c.penalty >= best) break
        let score = c.penalty
        for (const [j, x] of chosen.entries())
          if (i !== j && hit(x.bounds, c.bounds, 6)) score += 6500 + overlap(x.bounds, c.bounds) * 4
        if (score < best) {
          best = score
          chosen[i] = c
        }
      }
    }
  }
  return chosen
}

// src/evidence.ts
var relations = {
  proof: {
    label: "Proof references",
    help: "Follow theorem and axiom references in the body.",
    empty: "No indexed theorem or axiom appears in this body.",
  },
  type: {
    label: "Statement",
    help: "Follow names used in the type, including its hypotheses.",
    empty: "This type mentions no other indexed declaration.",
  },
  all: {
    label: "All references",
    help: "Follow references from the body, the statement or both.",
    empty: "No other indexed declaration appears here.",
  },
  usedBy: {
    label: "Used by",
    help: "Follow links in reverse to declarations that cite this one.",
    empty: "No indexed declaration cites this one.",
  },
}
var branchColor = (index) => palette[(index + 1) % palette.length]
function edge(g, from, to, mode) {
  const [owner, target] = mode === "usedBy" ? [to, from] : [from, to]
  const n = g.get(owner)
  const refs = []
  if (
    mode !== "type" &&
    n.body.includes(target) &&
    (mode !== "proof" || ["theorem", "axiom"].includes(g.get(target).kind))
  )
    refs.push({ part: "body", via: n.via["body:" + target] ?? [] })
  if (mode !== "proof" && n.type.includes(target))
    refs.push({ part: "statement", via: n.via["type:" + target] ?? [] })
  if (!refs.length) throw Error("No " + mode + " reference from " + from + " to " + to)
  const hidden = refs.every((r) => r.via.length > 0)
  return { owner, target, refs, hidden, description: refs.map((r) => r.part).join(" + ") }
}
function ancestry(d, at) {
  const chain = []
  let i = at
  while (i != null && d.stations[i]) {
    chain.unshift(i)
    i = d.stations[i].parent
  }
  return chain
}
function assumptions(n) {
  const common = ["propext", "Classical.choice", "Quot.sound"]
  const incomplete = n.axioms.includes("sorryAx")
  const other = n.axioms.filter((a) => a !== "sorryAx" && !common.includes(a))
  return { incomplete, other, hypotheses: n.binders?.filter((b) => b.hypothesis).length }
}
function count(n, label, plural = label + "s") {
  return n.toLocaleString("en") + " " + (n === 1 ? label : plural)
}

// src/layout.ts
var rad = Math.PI / 180
function polar(r, a, x = 510, y = 380) {
  return { x: x + r * Math.sin(a * rad), y: y - r * Math.cos(a * rad) }
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}
function along(a, b, d) {
  const t = d / (distance(a, b) || 1)
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
var xy = ({ x, y }) => x.toFixed(2) + " " + y.toFixed(2)
function path(p, radius = 17) {
  if (p.length < 2) return ""
  let s = "M" + xy(p[0])
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i - 1],
      b = p[i],
      c = p[i + 1]
    const r = Math.min(distance(a, b) / 2, distance(c, b) / 2, radius)
    s += " L" + xy(along(b, a, r)) + " Q" + xy(b) + " " + xy(along(b, c, r))
  }
  return s + " L" + xy(p[p.length - 1])
}
function arcChain(points, cx = 510, cy = 380) {
  let result = []
  for (let i = 0; i < points.length; i++) {
    const [r, a] = points[i],
      prev = points[i - 1]
    if (prev && r === prev[0]) {
      const span = a - prev[1],
        pitch = Math.sign(span)
      const margin = Math.min(7, Math.abs(span) / 3)
      for (let d = margin; d < Math.abs(span) - margin + 0.1; d += 3)
        result.push(polar(r, prev[1] + pitch * d, cx, cy))
    }
    result.push(polar(r, a, cx, cy))
  }
  return result
}
var orbital = [
  [
    [392, 270, "n"],
    [347, 270, "s"],
    [189, 270],
    [189, 297, "e"],
    [189, 325, "w"],
    [189, 353, "w"],
    [189, 396],
    [320, 396, "e"],
  ],
  [
    [383, 244, "s"],
    [292, 244],
    [292, 256, "w"],
    [292, 288, "w"],
    [292, 311, "w"],
    [292, 330, "w"],
    [292, 342],
    [326, 342],
    [326, 367, "e"],
  ],
  [
    [394, 69, "n"],
    [259, 69],
    [259, 58, "e"],
    [259, 42, "e"],
    [259, 16, "e"],
    [259, 7],
    [121, 7],
    [121, -7, "w"],
    [121, -53, "w"],
  ],
  [
    [397, 93, "s"],
    [293, 93, "n"],
    [194, 93],
    [194, 74, "w"],
    [194, 50, "e"],
    [120, 50],
    [120, 71, "w"],
    [120, 111, "s"],
  ],
  [
    [388, 114, "s"],
    [294, 114],
    [294, 128, "e"],
    [294, 153, "e"],
    [294, 181, "s"],
    [294, 207, "w"],
    [294, 224],
    [363, 224, "w"],
  ],
  [
    [206, 244, "w"],
    [206, 217, "w"],
    [206, 183, "e"],
    [206, 157, "e"],
    [206, 132],
    [120, 132],
    [120, 182, "s"],
    [120, 230, "w"],
  ],
  [
    [441, 293, "w"],
    [346, 293],
    [346, 306, "w"],
    [346, 318, "w"],
    [346, 323.8],
    [236, 323.8],
    [236, 351, "w"],
    [236, 378, "n"],
    [236, 409],
    [339, 409, "e"],
  ],
  [
    [417, 126, "e"],
    [352, 126],
    [352, 147, "e"],
    [352, 163],
    [249, 163],
    [249, 188, "n"],
    [249, 215, "w"],
    [249, 236],
    [152, 236],
    [152, 265, "e"],
    [152, 298, "e"],
  ],
]
var linear = [
  [
    [84, 325, "n"],
    [245, 325, "n"],
    [346, 325],
    [420, 251, "w"],
    [465, 206],
    [535, 206, "n"],
    [660, 206, "n"],
    [725, 206],
    [837, 94],
    [925, 94, "s"],
  ],
  [
    [85, 236, "s"],
    [169, 152, "w"],
    [235, 86],
    [365, 86, "n"],
    [481, 86],
    [519, 124, "e"],
    [712, 317],
    [786, 317, "s"],
    [926, 317, "s"],
  ],
  [
    [107, 462, "w"],
    [241, 462],
    [340, 363, "s"],
    [440, 263],
    [510, 263, "s"],
    [600, 263, "s"],
    [730, 263],
    [819, 174, "e"],
    [916, 174, "s"],
  ],
  [
    [95, 592, "w"],
    [206, 592, "n"],
    [345, 592],
    [445, 492, "n"],
    [530, 402],
    [602, 402, "n"],
    [715, 402, "n"],
    [802, 402],
    [901, 501, "e"],
  ],
  [
    [180, 690, "s"],
    [352, 690],
    [451, 591, "e"],
    [535, 507],
    [610, 507, "n"],
    [710, 507, "n"],
    [810, 607, "e"],
    [902, 699, "w"],
  ],
  [
    [163, 393, "n"],
    [237, 393],
    [339, 495, "w"],
    [460, 616],
    [561, 616, "s"],
    [656, 616, "s"],
    [733, 616],
    [809, 540, "e"],
    [937, 412, "n"],
  ],
  [
    [95, 40, "e"],
    [179, 40, "n"],
    [261, 40],
    [366, 145],
    [445, 145, "n"],
    [660, 145, "w"],
    [700, 145],
    [794, 239],
    [870, 239, "n"],
    [944, 239, "s"],
  ],
  [
    [57, 687, "e"],
    [57, 545, "w"],
    [57, 436],
    [139, 354],
    [280, 354, "n"],
    [366, 354],
    [452, 440],
    [580, 440, "n"],
    [758, 440, "s"],
    [848, 373],
    [938, 373, "n"],
  ],
]
function normal(at) {
  return { x: at === "e" ? 1 : at === "w" ? -1 : 0, y: at === "s" ? 1 : at === "n" ? -1 : 0 }
}
function network(lines, layout) {
  const circ = layout === "circle"
  const d = {
    width: 1020,
    height: 760,
    tracks: [],
    stations: [],
    dial: circ,
    overview: true,
  }
  const plan2 = circ ? orbital : linear
  if (lines.length >= 3 && lines.length <= 8 && lines.every((l) => l.stops.length === 6)) {
    lines.forEach((l, i) => {
      const order = { 3: [0, 3, 4], 4: [0, 2, 4, 5], 5: [0, 1, 2, 3, 4] }
      const row2 = plan2[order[lines.length]?.[i] ?? i],
        pairs = row2.map(([x, y]) => [x, y])
      d.tracks.push({
        color: l.color,
        points: circ ? arcChain(pairs) : pairs.map(([x, y]) => ({ x, y })),
      })
      row2
        .filter((a) => a[2])
        .forEach(([a, b, dir], k) => {
          const { x, y } = circ ? polar(a, b) : { x: a, y: b },
            v = normal(dir)
          const code = k === 0 ? l.code : void 0
          d.stations.push({
            ...l.stops[k],
            x,
            y,
            code,
            dx: v.x * (code ? 20 : 14),
            dy: v.y * (code ? 24 : 19),
            color: l.color,
          })
        })
    })
  } else {
    d.dial = false
    const max = Math.max(...lines.map((l) => l.stops.length))
    const gap = circ ? 112 : 130,
      w = Math.max(900, circ ? lines.length * gap * 2 + 540 : max * 185 + 110),
      h = circ ? w : Math.max(460, gap * lines.length + 120)
    d.width = w
    d.height = h
    lines.forEach((l, i) => {
      const r = 210 + gap * i
      const row2 = l.stops.map((s, j) => {
        const t = j / Math.max(l.stops.length - 1, 1)
        const p = circ
          ? polar(r, 25 + t * 310, w / 2, h / 2)
          : { x: 135 + t * (w - 270), y: h / 2 + gap * (i - (lines.length - 1) / 2) }
        d.stations.push({
          ...p,
          id: s.id,
          label: s.label,
          color: l.color,
          code: j ? void 0 : l.code,
          dx: 0,
          dy: -25,
        })
        return p
      })
      d.tracks.push({
        color: l.color,
        points:
          circ && row2.length > 1
            ? arcChain(
                [
                  [r, 25],
                  [r, 335],
                ],
                w / 2,
                h / 2,
              )
            : row2,
      })
    })
  }
  return d
}
function dependencies(g, id, layout, opts = {}) {
  const mode = opts.relation ?? "proof",
    circ = layout === "circle"
  const root = trie(
    g,
    id,
    mode,
    opts.levels ?? (circ ? 2 : 3),
    opts.breadth ?? 6,
    opts.limit ?? (circ ? 21 : 42),
  )
  const indices = /* @__PURE__ */ new Map()
  const pos = /* @__PURE__ */ new Map(),
    leaf = /* @__PURE__ */ new Map()
  let cursor = 0,
    max = 0
  function assign(b) {
    max = Math.max(max, b.depth)
    const kids = b.children.map(assign)
    const slot = kids.length ? (kids[0] + kids[kids.length - 1]) / 2 : cursor++
    leaf.set(b, slot)
    return slot
  }
  assign(root)
  const ring = Math.max(
      140,
      Math.min(480, root.children.length * 24, cursor * 24) + Math.max(0, cursor - 12) * 6,
    ),
    pad = 148,
    margin = 55,
    delta = layout === "tree" ? 249 : 270
  const w = circ ? ring * max * 2 + 310 : pad * 2 + max * delta,
    h = circ ? ring * max * 2 + 178 : margin * 2 + Math.max(0, cursor - 1) * 70
  const d = {
    width: w,
    height: h,
    stations: [],
    tracks: [],
    orbit: circ ? ring : void 0,
  }
  function plot(b, color, parent) {
    const level = b.depth,
      slot = leaf.get(b)
    const a = cursor <= 1 ? 90 : (slot * 360) / cursor + 35
    const p = circ
      ? polar(ring * level, a, w / 2, h / 2)
      : { x: pad + level * delta, y: margin + slot * 70 }
    pos.set(b, p)
    indices.set(b, d.stations.length)
    const via = parent && edge(g, parent.id, b.id, mode).hidden
    if (parent) {
      const par = pos.get(parent)
      let points
      if (circ)
        points = parent.depth
          ? [
              par,
              ...arcChain(
                [
                  [
                    ring * (level - 0.57),
                    cursor <= 1 ? 90 : (leaf.get(parent) * 360) / cursor + 35,
                  ],
                  [ring * (level - 0.57), a],
                ],
                w / 2,
                h / 2,
              ),
              p,
            ]
          : [par, p]
      else if (layout === "tree") {
        const x = par.x + delta * 0.52
        points = [par, { x, y: par.y }, { x, y: p.y }, p]
      } else {
        const dy = Math.min(Math.abs(p.y - par.y) / 2, 30) * Math.sign(p.y - par.y)
        const x = (par.x + p.x) / 2
        points = [
          par,
          { x: x - Math.abs(dy), y: par.y },
          { x, y: par.y + dy },
          { x, y: p.y - dy },
          { x: x + Math.abs(dy), y: p.y },
          p,
        ]
      }
      d.tracks.push({ color, points, branch: true, hidden: !!via })
    }
    d.stations.push({
      ...p,
      id: b.id,
      parent: parent ? indices.get(parent) : void 0,
      dx: Math.sign(p.x - w / 2),
      dy: 0,
      label: g.label(b.id),
      color,
      more: b.more,
      repeat: b.repeated,
      focus: !parent,
      via: !!via,
    })
    b.children.forEach((c, i) => plot(c, level === 0 ? branchColor(i) : color, b))
  }
  plot(root, g.stops.get(id)?.line.color ?? "#192c4c")
  return d
}

// src/draw.ts
function esc(t) {
  return String(t ?? "").replace(
    /[&<>"']/g,
    (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x],
  )
}
var symbols = {
  back: "M15 6l-6 6 6 6",
  next: "M9 6l6 6-6 6",
  left: "M20 12H4m6-6-6 6 6 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  up: "M7 15l5-5 5 5",
  down: "M5 16v4h14v-4M12 3v12m-5-5 5 5 5-5",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2m11-11h-2M3 12H1M4 4l1.5 1.5m13 13L20 20m0-16-1.5 1.5m-13 13L4 20",
  moon: "M20.8 14A9 9 0 0 1 10 3.2a9 9 0 1 0 10.8 10.8Z",
  stack: "m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5",
  eye: "M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7v.4m0 3v6",
  target:
    "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v4m0 14v4M1 12h4m14 0h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  copy: "M9 8h11v13H9zM15 5V3H4v13h2",
  x: "M6 6l12 12M6 18 18 6",
  circle: "M22 12a10 10 0 1 1-10-10m6 10a6 6 0 1 1-6-6h5V2M12 10v4",
  tube: "M2 8h7l7 8h6M2 16h6l7-8h7",
  tree: "M3 12h6V5h7M9 12v7h7M16 3h4v4h-4zM16 17h4v4h-4z",
  search: "M16 16l5 5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9.5 9a2.6 2.6 0 1 1 4 2.2Q12 12 12 14m0 3v.1",
  play: "M7 4l12 8-12 8z",
  pause: "M8 5v14M16 5v14",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
  link: "M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 1 0-5.5-6L12 6m2 5a4 4 0 0 0-6-.5l-4 4a4 4 0 1 0 5.5 6L12 18",
  external: "M14 4h6v6m0-6L10 14m-1-9H4v15h15v-5",
  code: "M8 6l-6 6 6 6m8-12 6 6-6 6M14 3l-4 18",
  list: "M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12",
  book: "M12 6Q7 2 2 5v14q5-3 10 0 5-3 10 0V5q-5-3-10 1v13",
  pin: "M12 21q-8-7-8-12a8 8 0 1 1 16 0q0 5-8 12M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  open: "M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6",
  check: "M4 12l5 5L20 6",
  expand: "M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4",
}
function icon(name, size = 18) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="' +
    (name === "play" ? "currentColor" : "none") +
    '" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    symbols[name] +
    '"/></svg>'
  )
}
var logo =
  '<svg aria-hidden="true" viewBox="0 0 40 40" width="36" height="36" fill="none" stroke-width="5.5"><circle cx="20" cy="20" r="14" stroke="#ff614f" stroke-dasharray="64 24" transform="rotate(13 20 20)"/><path d="M2 22h12q3 0 5-3l7-10q2-3 5-3h7" stroke="#64c9ff"/><path d="M20 38V26q0-4 4-4h14" stroke="#ffd04a"/><circle cx="19" cy="19" r="4.7" fill="white" stroke="#15213d" stroke-width="2.5"/></svg>'
function dial() {
  let ticks = ""
  for (let i = 0; i < 60; i++)
    ticks +=
      '<path transform="rotate(' +
      i * 6 +
      ')" d="M0 -76v' +
      (i % 5 ? 3 : 6) +
      '" stroke="var(--secondary)" stroke-width="' +
      (i % 5 ? 1 : 1.6) +
      '"/>'
  return (
    '<g transform="translate(510 380)" class="dial" text-anchor="middle">' +
    ticks +
    '<circle r="61" stroke="var(--rule)" stroke-width="1.25" fill="none"/><text y="-1" class="dialTitle">Lean 4</text><text y="20" class="dialSub">ATLAS</text></g>'
  )
}
function station(s, active, overview, g, index, cap2, short) {
  const c = route(s.color),
    dx = cap2?.dx ?? 0,
    dy = cap2?.dy ?? 0,
    anchor = cap2?.anchor ?? "middle"
  const name = g.get(s.id).name
  let marker = s.code
    ? '<circle r="14" fill="' +
      c +
      '" stroke="var(--paper)" stroke-width="2.5"/><text y="5" text-anchor="middle" fill="' +
      onRoute(s.color) +
      '" class="key">' +
      esc(s.code) +
      "</text>"
    : '<circle r="' +
      (s.focus ? 11 : 7.1) +
      '" fill="var(--paper)" stroke="' +
      (active || s.focus ? "var(--ink)" : c) +
      '" stroke-width="3.8"/>'
  if (active || s.focus)
    marker =
      '<circle r="23" fill="' +
      c +
      '" opacity=".13"/><circle r="17" stroke="' +
      c +
      '" stroke-width="2" fill="var(--paper)"/>' +
      marker +
      (s.code ? "" : '<circle r="4" fill="' + c + '"/>')
  const [top, bottom] = s.focus && overview ? coreLabel(s.label) : ["", ""]
  const root =
    '<circle fill="var(--accent)" stroke="var(--paper)" stroke-width="7" r="74"/><circle fill="none" stroke="' +
    c +
    '" stroke-width="3" r="80"/><g text-anchor="middle" fill="var(--inverse)"><text y="-21" class="core">' +
    (g.get(s.id).kind === "theorem" ? "THEOREM" : "FOCUS") +
    '</text><text y="5" font-size="16" font-weight="bold">' +
    esc(top) +
    '</text><text y="26" font-size="16" font-weight="bold">' +
    esc(bottom) +
    "</text></g>"
  const mobile = short
    ? '<text x="' +
      short.dx +
      '" y="' +
      (short.dy + 9) +
      '" class="label shortLabel" text-anchor="' +
      short.anchor +
      '">' +
      short.parts
        .map(
          (t, i, a) =>
            '<tspan x="' +
            short.dx +
            '" dy="' +
            (i ? 30 : a.length > 1 ? -15 : 0) +
            '">' +
            esc(t) +
            "</tspan>",
        )
        .join("") +
      "</text>"
    : ""
  const text = overview
    ? '<text x="' +
      dx +
      '" y="' +
      (dy + 5.2) +
      '" class="label" text-anchor="' +
      anchor +
      '">' +
      (cap2?.parts ?? [s.label])
        .map(
          (t, i, a) =>
            '<tspan x="' +
            dx +
            '" dy="' +
            (i ? 17 : a.length > 1 ? -8.5 : 0) +
            '">' +
            esc(t) +
            "</tspan>",
        )
        .join("") +
      "</text>"
    : '<g class="paper"><rect x="-96" y="-25" width="192" height="50" rx="6" fill="' +
      (s.focus ? "var(--accent)" : "var(--panel)") +
      '" stroke="' +
      (s.focus ? "var(--accent)" : c) +
      '" stroke-width="2.6"/><text class="branchLabel" text-anchor="middle" y="-3" fill="' +
      (s.focus ? "var(--inverse)" : "var(--ink)") +
      '">' +
      esc(fitText(s.label, s.more || s.repeat ? 146 : 174, "700 15px " + font)) +
      '</text><text class="smallLabel" text-anchor="middle" y="14" fill="' +
      (s.focus ? "var(--inverse)" : "var(--secondary)") +
      '">' +
      esc(fitText(name.split(".").slice(-2).join("."), 174, "10.8px monospace", true)) +
      "</text>" +
      (s.more || s.repeat
        ? '<g transform="translate(92 -21)"><rect fill="' +
          c +
          '" rx="10" width="34" height="21" x="-17" y="-10.5"/><text text-anchor="middle" class="more" fill="' +
          onRoute(s.color) +
          '" y="4">' +
          (s.repeat ? "R" : "+" + s.more) +
          "</text></g>"
        : "") +
      "</g>"
  return (
    '<g class="station' +
    (active ? " active" : "") +
    '" role="button" aria-pressed="' +
    active +
    '" tabindex="0" aria-label="' +
    esc(
      s.label +
        " · " +
        name +
        (s.repeat ? " · repeated" : s.more ? " · " + s.more + " more" : "") +
        (s.via ? " · via helper" : ""),
    ) +
    '" data-index="' +
    index +
    '" data-id="' +
    esc(s.id) +
    '" transform="translate(' +
    s.x +
    " " +
    s.y +
    ')"><title>' +
    esc(name + " · " + (g.stops.get(s.id)?.stop.text ?? g.get(s.id).doc)) +
    '</title><circle r="19" fill="transparent"/>' +
    (s.focus && overview ? root : (overview ? marker : "") + text + mobile) +
    "</g>"
  )
}
var measured = /* @__PURE__ */ new WeakMap()
function labelsFor(d, highlight2) {
  if (!d.overview) return { labels: d.orbit ? captions(d) : [], short: /* @__PURE__ */ new Map() }
  const cached = measured.get(d) ?? {
    labels: captions(d),
    compact: /* @__PURE__ */ new Map(),
  }
  if (document.fonts?.status !== "loading") measured.set(d, cached)
  const subset = d.stations.filter((s) => highlight2?.has(s.id))
  const key = JSON.stringify(subset.map((s) => s.id))
  let short = cached.compact.get(key)
  if (!short) {
    short = new Map(
      captions(
        { ...d, stations: subset, tracks: [] },
        29,
        d.stations.filter((s) => !highlight2?.has(s.id)),
      ).map((c, i) => [subset[i].id, c]),
    )
    if (cached.compact.size >= 32) cached.compact.clear()
    cached.compact.set(key, short)
  }
  return { labels: cached.labels, short }
}
function drawing(d, g, id, filter, highlight2) {
  const tracks = d.tracks
    .map((t, i) => {
      const mute = filter && d.overview && g.data.lines[i].code !== filter
      const a = path(t.points),
        w = t.branch ? 5 : 9
      return (
        '<g class="track" opacity="' +
        (mute ? 0.12 : 1) +
        '"><path d="' +
        a +
        '" stroke="var(--paper)" stroke-width="' +
        (w + 4) +
        '"/><path class="rail" d="' +
        a +
        '" stroke="' +
        route(t.color) +
        '" stroke-width="' +
        w +
        '" ' +
        (t.hidden ? 'stroke-dasharray="7 6"' : "") +
        "/></g>"
      )
    })
    .join("")
  const rings = d.orbit
    ? Array.from(
        { length: Math.round((d.width - 310) / 2 / d.orbit) },
        (_, i) =>
          '<circle cx="' +
          d.width / 2 +
          '" cy="' +
          d.height / 2 +
          '" r="' +
          (i + 1) * d.orbit +
          '" fill="none" stroke="var(--rule)" stroke-width="1.5"/>',
      ).join("")
    : ""
  const circles = d.dial
    ? '<g transform="translate(510 380)" fill="none" stroke="var(--grid)"><circle r="85"/><circle r="155"/><circle r="228"/><circle r="277"/><circle r="345"/><circle r="383" stroke-dasharray="2 6"/></g>' +
      dial()
    : ""
  const { labels, short } = labelsFor(d, highlight2)
  const stations = d.stations
    .map(
      (s, i) =>
        '<g opacity="' +
        (filter && d.overview && g.stops.get(s.id)?.line.code !== filter ? 0.19 : 1) +
        '">' +
        station(s, s.id === id, !!(d.overview || d.orbit), g, i, labels[i], short.get(s.id)) +
        "</g>",
    )
    .join("")
  return (
    '<svg class="diagram" role="group" aria-label="' +
    (d.overview ? "Route map" : "Dependencies") +
    '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    d.width +
    " " +
    d.height +
    '">' +
    rings +
    circles +
    '<g class="tracks" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
    tracks +
    "</g>" +
    stations +
    "</svg>"
  )
}

// src/logic.ts
var phrases = {
  atom: "",
  and: "Both must hold",
  or: "At least one holds",
  iff: "These are equivalent",
  not: "This cannot hold",
  eq: "These are equal",
  ne: "These differ",
  implies: "If the first holds, so does the second",
  forall: "For every",
  exists: "There exists",
}
function conclusion(logic, depth = 0) {
  if (logic.op === "atom") return '<code class="literal">' + esc(logic.text) + "</code>"
  const connector = {
    eq: "=",
    ne: "≠",
    iff: "↔",
    implies: "↓",
    and: "and",
    or: "or",
  }
  const children = logic.parts.map((c) => conclusion(c, depth + 1))
  return `<div class="logic lvl${depth % 3}"><strong>${phrases[logic.op]}</strong>${logic.text ? '<code class="witness">' + esc(logic.text) + "</code>" : ""}<div class="logicBody">${children.join('<small class="junction">' + (connector[logic.op] ?? "") + "</small>")}</div></div>`
}
function summary(n) {
  if (!n.logic) return "Defined in " + n.module + "."
  const quant = n.binders?.filter((b) => !b.hypothesis).length ?? 0
  const hypotheses = n.binders?.filter((b) => b.hypothesis).length ?? 0
  const count2 = (k, noun, plural = noun + "s") => k + " " + (k === 1 ? noun : plural)
  const scope2 = [
    quant ? count2(quant, "parameter") : "",
    hypotheses ? count2(hypotheses, "hypothesis", "hypotheses") : "",
  ]
    .filter(Boolean)
    .join(" · ")
  const description = {
    atom: "A single conclusion",
    and: "A pair of conclusions",
    or: "At least one alternative",
    iff: "An equivalence",
    eq: "An equality",
    ne: "An inequality",
    not: "A negation",
    exists: "An existence claim",
    forall: "A universal claim",
    implies: "An implication",
  }
  return [description[n.logic.op], scope2].filter(Boolean).join(" · ")
}

// src/inspector.ts
var cap = (v) => v.toString().padStart(2, "0")
var button = (action, title, body, cls = "") =>
  `<button type="button" class="${cls}" data-act="${esc(action)}" aria-label="${esc(title)}" title="${esc(title)}">${body}</button>`
var tool = (action, title, glyph, cls = "round") => button(action, title, icon(glyph), cls)
function badge(l) {
  return `<span class="badge" style="--active:${route(l.color)};--on-active:${onRoute(l.color)}">${esc(l.code)}</span>`
}
function row(g, id, link) {
  const n = g.get(id),
    s = g.stops.get(id)
  const ref = link && edge(g, link.from, id, link.mode)
  const detail = s ? n.name.split(".").slice(-2).join(".") : n.name
  const info = ref?.refs
    .map((r) => r.part + (r.via.length ? " via " + r.via.join(" → ") : ""))
    .join(" · ")
  const subtitle = ref ? detail : n.kind + " · " + n.name
  const tag = ref && (link?.mode === "all" || link?.mode === "usedBy") ? ref.description : ""
  return `<button class="row${ref?.hidden ? " more" : ""}" data-id="${esc(id)}" ${link ? 'data-reference="' + link.mode + '"' : ""} title="${esc([n.name, info].filter(Boolean).join(" · "))}" style="--active:${route(link?.color ?? s?.line.color ?? "#778699")}">
  <span class="dot"></span><div>${esc(g.label(id))}${tag ? '<span class="edgeKind">' + esc(tag) + "</span>" : ""}<small>${esc(subtitle)}${ref?.hidden ? " · via helper" : ""}</small></div>${icon("next", 16)}</button>`
}
function timeline(t) {
  const labels = Array.from(new Set(t.spans.map((r) => r.label)))
  return `<div class="callTrace"><div class="space"><span>Steps before refusal</span><strong>${t.ordinal}</strong></div>
 <div class="spans">${t.spans.map((r) => `<span style="flex-grow:${r.count};--track:${route(branchColor(labels.indexOf(r.label)))}">${esc(r.label)} · ${r.count}</span>`).join("")}</div>
 <div class="stopMark">${icon("x", 15)} ${esc(t.actor)} · local step ${t.step}</div></div>`
}
function recordedExample(ex, opt) {
  const current = ex.rows[opt] ?? ex.rows[0]
  return `<h2>${esc(ex.title)}</h2><p>Selected input · <strong>${esc(current.choice)}</strong></p>
 <p>${esc(current.explanation)}</p><h3>Example source</h3><p>This code ran when the atlas was built. Choosing an input displays the recorded result.</p>
 <pre>${esc(ex.source)}</pre>`
}
function sample(ex, opt) {
  const current = ex.rows[opt] ?? ex.rows[0]
  const cell = (a, cls = "") =>
    `<span class="cell ${a === "·" ? "blank" : cls}"${a === "·" ? ' aria-label="Empty"' : ""}>${esc(a)}</span>`
  const result = current.trace
    ? timeline(current.trace)
    : current.before
      ? `<div class="cells"><div class="bank"><small>Before</small><div>${current.before.map((v) => cell(v)).join("")}</div></div>${icon("arrow", 18)}
     <div class="bank"><small>${current.after ? "After" : "Result"}</small><div>${current.after?.map((v, i) => cell(v, v !== current.before?.[i] ? "new" : "")).join("") ?? '<span class="cell conflict">' + esc(current.result) + "</span>"}</div></div></div>`
      : `<div class="calc ${current.success ? "ok" : "warn"}">${esc(current.result)}</div>`
  return `<section class="illustration" aria-label="Recorded Lean example">
    <div class="space"><span class="caps">${esc(ex.title)}</span>${ex.source ? button("readExample", "Inspect recorded Lean example", icon("code", 14) + " Recorded in Lean", "tiny exerciseSource") : "<small>Recorded in Lean</small>"}</div>
    ${ex.context ? `<p>${esc(ex.context)}</p>` : ""}
    <div class="options" role="group" aria-label="Example inputs">${ex.rows.map((r, i) => `<button aria-pressed="${i === opt}" data-choice="${i}">${esc(r.choice)}</button>`).join("")}</div>
    <div class="outcome">${result}<p>${esc(current.explanation)}</p>${current.connection ? `<button class="connect" data-act="connection"><span>${esc(current.connection)}</span>${icon("arrow", 16)}</button>` : ""}</div>
    </section>`
}
function clauseLinks(g, refs = []) {
  if (!g || !refs.length) return ""
  return `<div class="clauseLinks"><small>Indexed names</small>${[...new Set(refs)]
    .map((id) => {
      const n = g.get(id)
      return `<button data-id="${esc(id)}" data-reference="type" data-clause title="${esc(n.name)}" aria-label="Open ${esc(n.kind)} ${esc(n.name)}"><code>${esc(n.name.split(".").slice(-2).join("."))}</code>${icon("arrow", 13)}</button>`
    })
    .join("")}</div>`
}
function binding(n, b, g) {
  const i = n.binders.indexOf(b)
  return `<div class="binding"><b>${esc(b.label)}</b><code>${esc(b.type)}</code></div>${clauseLinks(g, n.clauses?.binders[i])}`
}
function readingGuide(n, reading, wide, g) {
  const logic = n.logic
  const rows = []
  const hypotheses = n.binders?.filter((b) => b.hypothesis) ?? []
  const params = n.binders?.filter((b) => !b.hypothesis) ?? []
  if (reading.given)
    rows.push({
      title: "Given",
      text: reading.given,
      lean: hypotheses.map((b) => binding(n, b, g)).join(""),
    })
  const headings = {
    iff: ["Equivalent conditions · A", "Equivalent conditions · B"],
    and: ["First conclusion", "Second conclusion"],
    exists: ["There exists"],
    not: ["Ruled out"],
    eq: ["Equality"],
  }
  reading.parts.forEach((part, i) => {
    const expr = logic.op === "and" || logic.op === "iff" ? logic.parts[i] : logic
    rows.push({
      title: headings[logic.op]?.[i] ?? "Conclusion",
      text: part,
      lean: conclusion(expr) + clauseLinks(g, n.clauses?.conclusions[i]),
    })
  })
  const paired = logic.op === "and" || logic.op === "iff"
  return `<div class="reading">
  <h2>${esc(reading.question)}</h2>
  <p class="note">${wide ? "Read the explanation alongside its Lean expressions." : "Open a clause to see its Lean expressions."}${n.clauses ? " Indexed names can include implicit arguments." : ""}</p>
  ${rows
    .map((r, i) => {
      const join =
        i === 0
          ? ""
          : paired && i === rows.length - 1
            ? logic.op === "iff"
              ? "if and only if"
              : "and"
            : "then"
      return (
        (join ? `<div class="bridge">${join}</div>` : "") +
        `<details class="clause" ${wide ? "open" : ""}><summary><span class="caps">${esc(r.title)}</span><span>${esc(r.text)}</span></summary><div class="exact">${r.lean}</div></details>`
      )
    })
    .join("")}
  ${params.length ? `<details><summary>Parameters · ${params.length}</summary>${params.map((b) => binding(n, b, g)).join("")}</details>` : ""}
  <details><summary>Complete Lean statement</summary><pre>${esc(n.signature)}</pre></details>
  </div>`
}
function statement(n, wide = false, reading, g) {
  const slots = n.binders ?? [],
    params = slots.filter((b) => !b.hypothesis),
    given = slots.filter((b) => b.hypothesis)
  const rows = (bs) => bs.map((b) => binding(n, b, g)).join("")
  const title = `<div class="space"><code class="declarationName">${esc(n.kind)} ${esc(n.name)}</code>${wide ? "" : tool("readClaim", "Open statement diagram", "expand")}</div>
  ${!wide && g && g.data.nodes.length > 1 ? `<button class="inlineLink compareLink" data-pair="${esc(n.id)}">${icon("link", 15)} Compare with another declaration</button>` : ""}`
  if (reading)
    return `<section class="source claim">${title}${readingGuide(n, reading, wide, g)}</section>`
  return `<section class="source claim">${title}
  ${params.length ? "<details" + (wide ? " open" : "") + "><summary>Parameters · " + params.length + "</summary>" + rows(params) + "</details>" : ""}
  ${given.length ? '<h3 style="margin-top:16px">Given</h3>' + rows(given) : ""}
  <h3 style="margin-top:16px">${n.claim ? "Conclusion" : "Type"}</h3>
  ${n.logic ? conclusion(n.logic) : "<pre>" + esc(n.claim || n.signature) + "</pre>"}
  ${clauseLinks(g, n.clauses?.conclusions.flat())}
  ${n.logic && n.logic.op !== "atom" ? "<details><summary>Original conclusion</summary><pre>" + esc(n.claim) + "</pre></details>" : ""}
  <p class="note">${given.length ? "These hypotheses belong to this statement. " : ""}See Lean for the original type and its axioms.</p></section>`
}
var axiomNames = {
  propext: "Equivalent propositions are equal.",
  "Classical.choice": "Choose an element of a nonempty type.",
  "Quot.sound": "Related elements have equal images in the quotient.",
  sorryAx: "Lean’s placeholder for a missing proof.",
}
function axioms(n) {
  return `<p class="note">These are the axioms Lean collected across dependencies. The claim lists the input hypotheses separately.</p>${n.axioms.length ? n.axioms.map((a) => `<p class="axiom"><code>${esc(a)}</code>${esc(Object.hasOwn(axiomNames, a) ? axiomNames[a] : "Additional axiom. Check its statement before relying on this result.")}</p>`).join("") : "<p>No axioms listed.</p>"}`
}
function sourceLink(n) {
  return n.url
    ? `<a target="_blank" rel="noopener noreferrer" href="${esc(n.url)}">Open source ${icon("external", 14)}</a>`
    : ""
}
function source(n) {
  return `<section class="source">
  <div class="space"><h3>${esc(n.kind)} · Statement</h3>${button("expand", "Open full source", icon("expand", 15) + " Expand", "tiny")}</div>
  <p class="note"><code>${esc(n.name)}</code></p><pre>${esc(n.signature)}</pre>
  <details open><summary>Transitive axioms · ${n.axioms.length}</summary>${axioms(n)}</details>
  ${n.source ? `<h3 style="margin-top:16px">Source · lines ${n.start}–${n.end}</h3><pre>${esc(n.source)}</pre>` : '<p class="note">Source text was omitted from this export.</p>'}${sourceLink(n)}</section>`
}
function inSource(n, target) {
  const found = n.mentions?.filter(([k]) => k === target)
  if (!found?.length)
    return n.mentions?.length
      ? '<p class="note">No source location is recorded for this reference. Lean may supply a name implicitly.</p>'
      : ""
  const detail = found.length === 1 ? "line " + found[0][1] : count(found.length, "mention")
  return `<button class="showMention" data-owner="${esc(n.id)}" data-target="${esc(target)}">${icon("code", 15)} Show in Lean · ${detail} ${icon("expand", 14)}</button>`
}
function fullSource(n, target) {
  const refs = (n.mentions ?? []).filter(([k]) => k === target?.id)
  const byLine = /* @__PURE__ */ new Map()
  for (const match of refs) {
    if (!byLine.has(match[1])) byLine.set(match[1], [])
    byLine.get(match[1]).push(match)
  }
  const render = (text, line) => {
    let at = 0,
      html = ""
    for (const [, , start, end] of (byLine.get(line) ?? []).sort((a, b) => a[2] - b[2])) {
      if (start < at) continue
      html += esc(text.slice(at, start)) + "<mark>" + esc(text.slice(start, end)) + "</mark>"
      at = end
    }
    return `<span class="codeLine" data-no="${line}">${html}${esc(text.slice(at))}</span>`
  }
  const lines = n.source
    ?.split("\n")
    .map((line, i) => render(line, n.start + i))
    .join("\n")
  const statement2 = `<h3>Statement</h3><pre>${esc(n.signature)}</pre>`
  const focus =
    target && refs.length
      ? `<div class="mentionHead">
  <div><small>Mentions of</small><code>${esc(target.name)}</code></div>
  <div class="space">${refs.length > 1 ? tool("priorMention", "Previous mention", "back") : ""}
  <small role="status"></small>
  ${refs.length > 1 ? tool("nextMention", "Next mention", "next") : ""}</div></div>
  <p class="note">Lean’s editor index locates the written name. The dependency comes from the compiled term. Implicit uses may have no source position.</p>`
      : ""
  const name = (text) => esc(text).replaceAll(".", ".<wbr>")
  const offset = Math.max(5, String(n.end).length + 2)
  return `<h2 class="sourceTitle">${name(n.name)}</h2><div class="space sourceLocation"><code>${name(n.module)} · L${n.start}–${n.end}</code> ${sourceLink(n)}</div>
 ${focus || statement2}${lines ? (focus ? "" : "<h3>Lean source</h3>") + '<pre tabindex="0" role="region" aria-label="Lean source" style="--line-offset:' + offset + 'ch" class="fullSource' + (focus ? " withMarks" : "") + '">' + lines + "</pre>" : "<p>Source text was omitted from this export.</p>"}
 ${focus ? "<details><summary>Complete Lean statement</summary><pre>" + esc(n.signature) + "</pre></details>" : ""}
 <details><summary>Transitive axioms · ${n.axioms.length}</summary>${axioms(n)}</details>`
}
function list(g, id, ids, mode, match = false) {
  const item = (k, i) => row(g, k, { from: id, mode, color: match ? branchColor(i) : void 0 })
  return (
    ids.slice(0, 30).map(item).join("") +
    (ids.length > 30
      ? `<details><summary>${ids.length - 30} more</summary>${ids
          .slice(30)
          .map((x, i) => item(x, i + 30))
          .join("")}</details>`
      : "")
  )
}
function navigation(line, index, project) {
  return `<div class="space"><button class="route" data-act="stops" title="Browse map stops">${badge(line)}<span>${esc(line.title)}<small class="kicker">${esc(project)}</small></span>${icon("list", 15)}</button>
 <div class="space">${tool("prev", "Previous stop", "back")}<span class="counter">${cap(index + 1)} / ${cap(line.stops.length)}</span>${tool("next", "Next stop", "next")}</div></div>`
}
function reference(g, { path: path2, mode }) {
  const links = path2.slice(1).map((to, i) => edge(g, path2[i], to, mode))
  const description = (r) =>
    esc(g.label(r.owner)) + " cites " + esc(g.label(r.target)) + (r.hidden ? " via a helper" : "")
  const first = links[0]
  const summary2 =
    links.length === 1
      ? description(first)
      : count(links.length, "link") +
        " from " +
        esc(g.label(path2[0])) +
        " · " +
        relations[mode].label
  return `<details class="reference"><summary>${summary2}</summary>
  ${links
    .map(
      (r, i) => `<section>${links.length === 1 ? "" : `<b>${i + 1}. ${description(r)}</b>`}
    ${r.refs
      .map(
        (
          ref,
        ) => `<div class="groupTitle">${ref.part === "body" ? "Body" : "Statement"} · ${ref.via.length ? count(ref.via.length, "hidden declaration") : "direct reference"}</div>
    <ol>${[g.get(r.owner).name, ...ref.via, g.get(r.target).name].map((s) => `<li><code>${esc(s)}</code></li>`).join("")}</ol>`,
      )
      .join("")}${r.hidden ? "" : inSource(g.get(r.owner), r.target)}</section>`,
    )
    .join("")}
  </details>`
}
function inspector(
  g,
  id,
  overview,
  tab,
  opt,
  guided = false,
  relation = "proof",
  passage,
  outgoing = "proof",
) {
  const n = g.get(id),
    s = g.stops.get(id),
    p = g.data.projects.find((p2) => id.startsWith(p2.id + "/"))
  const mode = overview ? "proof" : relation === "usedBy" ? outgoing : relation
  const refs = g.neighbors(id, mode),
    up = g.neighbors(id, "usedBy")
  const i = s?.line.stops.findIndex((t) => t.id === id) ?? 0
  const summary2 =
    s?.stop.text ||
    g.notes.get(id)?.text ||
    n.doc.trim().replaceAll("**", "").replaceAll(String.fromCharCode(96), "")
  const display = summary2 || summary(n)
  const otherBody = n.body.filter((x) => !refs.includes(x))
  const labels = [
    ["uses", mode === "type" ? "Type" : mode === "all" ? "All" : "Uses", refs.length],
    ["claim", "Claim", -1],
    ["incoming", "Used by", up.length],
    ["lean", "Lean", -1],
  ]
  const drill =
    overview && !guided
      ? button(
          "trace",
          "Explore dependencies",
          icon("tree") +
            '<span>Explore dependencies</span><span class="spacer"></span>' +
            icon("arrow"),
          "cta",
        )
      : ""
  const link = g.data.comparisons?.findIndex((c) => c.ids.includes(id)) ?? -1
  const actions = guided
    ? ""
    : `<div class="related">${button("route", "Plan a route from here", icon("pin", 15) + " Plan a route", "tiny")}${link >= 0 ? '<button class="tiny" data-compare="' + link + '">' + icon("link", 15) + " Compare models</button>" : ""}${button("evidence", "Inspect evidence", icon("stack", 15) + " Evidence", "tiny")}</div>`
  const selected = tab === "incoming" ? "usedBy" : mode
  const primary = tab === "incoming" ? up : refs
  const group =
    selected === "proof"
      ? "Theorems and axioms in the body"
      : selected === "type"
        ? "Names in the statement"
        : selected === "all"
          ? "Body and statement references"
          : "Declarations that cite this one"
  const chosen = s?.stop.exercise?.rows[opt]
  const application = chosen?.application
    ? `<div class="application"><div class="space"><b>${esc(chosen.choice)} · Recorded example</b>${button("example", "Change example", "Change", "tiny")}</div>${esc(chosen.application)}</div>`
    : ""
  const tabBody =
    tab === "claim"
      ? application + statement(n, false, g.reading(id), g)
      : tab === "lean"
        ? source(n)
        : `${primary.length ? '<div class="groupTitle">' + group + "</div>" + list(g, id, primary, selected, !overview && relation === selected) : `<p class="note">${relations[selected].empty}${selected !== "usedBy" ? " External constants and axioms can still matter." : ""}</p>`}
   ${selected === "proof" && n.type.length ? `<details><summary>Statement references · ${n.type.length}</summary>${list(g, id, n.type, "type")}</details>` : ""}
   ${selected !== "usedBy" && otherBody.length ? `<details><summary>Other body references · ${otherBody.length}</summary>${list(g, id, otherBody, "all")}</details>` : ""}
   ${selected !== "usedBy" && n.external.length ? `<details><summary>External constants · ${n.external.length}</summary><p>These names fall outside the selected modules. They can include Lean’s standard library.</p><pre>${esc(n.external.join("\n"))}</pre></details>` : ""}
   ${selected !== "usedBy" ? `<details><summary>Transitive axioms · ${n.axioms.length}</summary>${axioms(n)}</details>` : ""}`
  const risk = assumptions(n)
  const heading =
    s && overview && !guided
      ? navigation(s.line, i, p.title)
      : `<div class="route">${s ? badge(s.line) : icon("book")} ${esc(p.title)} · ${esc(n.kind)}</div>`
  return `<div class="panel">
  ${heading}
  <h1 tabindex="-1">${esc(g.label(id))}</h1>
  ${passage ? reference(g, passage) : ""}
  ${risk.incomplete ? '<p class="warning">Incomplete proof. This declaration depends on sorryAx.</p>' : ""}
  ${risk.other.length ? '<p class="warning">Additional axioms · ' + esc(risk.other.join(", ")) + "</p>" : ""}
  ${guided || (tab === "claim" && g.reading(id)) ? "" : '<p class="summary">' + esc(display) + "</p>"}
  ${s?.stop.note && tab === "uses" && !guided ? `<p class="boundary">${esc(s.stop.note)}</p>` : ""}
  ${s?.stop.exercise && tab === "uses" ? sample(s.stop.exercise, opt) : ""}
  ${(!s || s.line.proof) && !n.doc && tab === "uses" ? (n.logic ? '<div class="previewLogic">' + conclusion(n.logic) + "</div>" : `<pre>${esc(n.signature)}</pre>`) : ""}
  ${drill}${actions}
  <div class="tabs" role="group" aria-label="Declaration details">${labels.map(([key, label, num]) => `<button data-tab="${key}" aria-pressed="${tab === key}">${key === "lean" ? icon("code", 15) : ""}${label}${num >= 0 ? `<span class="count">${num}</span>` : ""}</button>`).join("")}</div>
  <div class="tabBody">${tabBody}</div>
  <div class="meta">${button("scope", "View indexed builds", esc(p.title) + " · Lean " + esc(p.lean) + (p.revision ? " · " + esc(p.revision.slice(0, 8)) : ""), "tiny")}<br>${esc(n.module)} · L${n.start}</div></div>`
}

// src/directory.ts
function directory(g, id) {
  const questions = [...g.stops.values()].some((s) => s.stop.reading)
  return `<h2>${questions ? "Browse by question" : "Browse map stops"}</h2>
  <p>Choose any of the ${count(g.stops.size, "labelled stop")}. ${g.data.lines.every((l) => l.proof) ? "Each line follows proof references." : "Each line groups a topic. Open Dependencies for the actual references."}</p>
  <div class="query">${icon("search", 18)}<input type="search" aria-label="Filter map stops" placeholder="${questions ? "Filter questions, titles or lines" : "Filter titles or lines"}"></div>
  <p class="dirStatus note" role="status"></p>
  <div class="directory">${g.data.lines
    .map((l) => {
      const p = g.data.projects.find((p2) => l.stops[0].id.startsWith(p2.id + "/"))
      const shared = p && l.stops.every((s) => s.id.startsWith(p.id + "/"))
      const project = shared ? p.title : ""
      return `<details ${g.stops.get(id)?.line === l ? "open" : ""}>
     <summary>${badge(l)} ${esc(l.title)} <small>${esc(project)} · ${l.stops.length}</small></summary>
     ${l.stops
       .map(
         (
           s,
           i,
         ) => `<button data-stop="${esc(s.id)}" ${s.id === id ? 'aria-current="location"' : ""}>
     <span>${esc(l.code)}${i + 1}</span><span>${esc(s.reading?.question ?? s.label)}<small>${esc(s.reading ? s.label : g.get(s.id).name)}</small></span>${icon(s.id === id ? "check" : "arrow", 16)}</button>`,
       )
       .join("")}
    </details>`
    })
    .join("")}</div>
  <p class="note">Looking for something else? <button class="inlineLink" data-act="search">Search all ${count(g.data.nodes.length, "declaration")} ${icon("arrow", 15)}</button></p>`
}
function bindDirectory(shell2) {
  const input = shell2.querySelector(".query input")
  const groups = Array.from(shell2.querySelectorAll(".directory details"))
  const original = groups.map((x) => x.open)
  const status = shell2.querySelector(".dirStatus")
  input.oninput = () => {
    const tokens2 = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
    let total = 0
    groups.forEach((group, index) => {
      const title = group.querySelector("summary").textContent
      let matches = 0
      for (const item of group.querySelectorAll("button")) {
        const text = [title, item.textContent, item.dataset.stop].join(" ").toLowerCase()
        item.hidden = !tokens2.every((q) => text.includes(q))
        if (!item.hidden) matches++
      }
      group.hidden = !matches
      group.open = tokens2.length ? matches > 0 : original[index]
      total += matches
    })
    status.textContent = tokens2.length ? count(total, "matching stop") : ""
  }
  input.onkeydown = (ev) => {
    if (ev.isComposing || !["ArrowDown", "Enter"].includes(ev.key)) return
    const first = shell2.querySelector(".directory details[open] button:not([hidden])")
    if (!first) return
    ev.preventDefault()
    if (ev.key === "Enter") first.click()
    else first.focus()
  }
  input.focus()
}

// src/camera.ts
var naturalScale = (d, box) => Math.min(box.width / d.width, box.height / d.height)
var clamp = (x, l, h) => Math.min(h, Math.max(l, x))
function centre(d, box, zoom, point) {
  const scale = zoom * naturalScale(d, box)
  return {
    zoom,
    tx: ((1 - zoom) * box.width) / 2 + (d.width / 2 - point.x) * scale,
    ty: ((1 - zoom) * box.height) / 2 + (d.height / 2 - point.y) * scale,
  }
}
function framed(d, box, strip) {
  const scale = naturalScale(d, box)
  const mid = { x: d.width / 2, y: d.height / 2 }
  if (!(scale > 0)) return { zoom: 1, tx: 0, ty: 0 }
  if (strip) return centre(d, box, Math.min(1, 1.24 / scale), mid)
  if (d.overview) return { zoom: 1, tx: 0, ty: 0 }
  if (scale >= 0.78) return centre(d, box, Math.min(1, 1.28 / scale), mid)
  const root = d.stations[0]
  const readable = Math.max(scale, Math.min(0.86, Math.max(0.68, box.width / 485)))
  const zoom = readable / scale
  const halfWidth = box.width / (2 * readable),
    halfHeight = box.height / (2 * readable)
  const margin = Math.min(halfWidth, d.orbit ? 95 : 121)
  const top = Math.min(halfHeight, d.orbit ? 94 : 42)
  const first = d.stations.filter((s) => s.focus || s.parent === 0)
  const minY = Math.min(...first.map((s) => s.y)),
    maxY = Math.max(...first.map((s) => s.y))
  const centreY = d.orbit ? mid.y : maxY - minY + 70 <= 2 * halfHeight ? (minY + maxY) / 2 : root.y
  const point = {
    x: clamp(mid.x, root.x - halfWidth + margin, root.x + halfWidth - margin),
    y: clamp(centreY, root.y - halfHeight + top, root.y + halfHeight - top),
  }
  return centre(d, box, zoom, point)
}
function viewport(d, box, c) {
  const { tx, ty, zoom } = c
  const scale = naturalScale(d, box) * zoom
  if (!(scale > 0)) return
  const width = box.width / scale,
    height = box.height / scale
  const x = d.width / 2 - (tx + (zoom * box.width) / 2) / scale
  const y = d.height / 2 - (ty + (zoom * box.height) / 2) / scale
  const hidden = d.stations.filter(
    (p) => p.x < x || p.x > x + width || p.y < y || p.y > y + height,
  ).length
  return { x, y, width, height, scale, hidden }
}
function finder(d) {
  const k = Math.min(160 / d.width, 96 / d.height)
  const w = d.width * k,
    h = d.height * k
  const dot = Math.min(3, Math.max(1.3, 12 * k))
  return `<button type="button" data-act="fit" class="icon" aria-label="Fit map" title="Fit map">${icon("fit")}<span class="offscreen" hidden></span></button>
 <div class="finder" hidden aria-hidden="true">
 <svg width="${Math.max(60, w + 12)}" height="${Math.max(40, h + 12)}" viewBox="-6 -6 ${w + 12} ${h + 12}">
 <rect width="${w}" height="${h}" fill="var(--soft)"/>
 ${d.stations.map((s) => `<circle cx="${s.x * k}" cy="${s.y * k}" r="${s.focus ? dot + 1 : dot}" fill="${route(s.color)}"/>`).join("")}
 <rect class="window" data-scale="${k}" stroke-width="1.5" rx="1.5" stroke="var(--link)" fill="var(--link)" fill-opacity="0.14"/>
 </svg>
 <span></span></div>`
}
function updateFinder(root, d, view) {
  const tool2 = root.querySelector("[data-act=fit]")
  const badge2 = tool2.querySelector(".offscreen")
  const mini = root.querySelector(".finder")
  const { hidden, x, y, width, height } = view
  const text = hidden + " off screen"
  if (badge2.textContent !== String(hidden)) {
    badge2.hidden = mini.hidden = !hidden
    badge2.textContent = String(hidden)
    tool2.title = hidden ? "Fit map · " + text : "Fit map"
    tool2.setAttribute("aria-label", tool2.title)
    mini.querySelector("span").textContent = text + " · Fit map"
  }
  if (!hidden) return
  const frame = mini.querySelector(".window")
  const k = Number(frame.dataset.scale)
  const left = clamp(x, 0, d.width),
    top = clamp(y, 0, d.height)
  frame.setAttribute("x", String(k * left))
  frame.setAttribute("y", String(k * top))
  frame.setAttribute("width", String(k * (clamp(x + width, 0, d.width) - left)))
  frame.setAttribute("height", String(k * (clamp(y + height, 0, d.height) - top)))
}

// src/walk.ts
function plan(g, trip) {
  const { from, to, mode } = trip
  if (!g.byId.has(from) || !g.byId.has(to) || from === to) return
  const ids = g.path(from, to, mode)
  if (!ids.length) return
  return {
    title: g.label(from) + " → " + g.label(to),
    intro: relations[mode].help,
    steps: ids.map((id, i) => {
      const next = ids[i + 1]
      if (!next)
        return {
          id,
          why:
            "Destination reached in " +
            count(i, "link") +
            ". Open the dependency view to see the other branches.",
        }
      const r = edge(g, id, next, mode)
      const part = r.refs.length === 2 ? "both its body and its statement" : "its " + r.refs[0].part
      return {
        id,
        why:
          g.label(r.owner) +
          " cites " +
          g.label(r.target) +
          " in " +
          part +
          "." +
          (r.hidden ? " The reference passes through a hidden declaration." : ""),
      }
    }),
  }
}
function routeWindow(width, height) {
  const compact = width < 560 || height < 360
  const gap = compact ? 83 : 111
  const minScale = compact ? 0.79 : 0.69
  const count2 = Math.max(2, Math.min(6, Math.floor((height / minScale - 20) / gap)))
  return { compact, count: count2 }
}
function itinerary(g, t, at, mode, compact, capacity = 6) {
  const width = compact ? 378 : 748
  const gap = compact ? 83 : 111
  const left = compact ? 33 : 74
  const start = Math.max(
    0,
    Math.min(t.steps.length - capacity, at - Math.floor((capacity - 1) / 2)),
  )
  const rows = t.steps.slice(start, start + capacity)
  const height = rows.length * gap + 20
  const d = { width, height, stations: [], tracks: [] }
  const rails = [],
    stops = []
  rows.forEach(({ id }, i) => {
    const step = start + i
    const n = g.get(id)
    const line = g.stops.get(id)?.line
    const color = line?.color ?? "#192c4c"
    const y = 10 + (i + 0.5) * gap
    const focused = step === at
    const name = g.label(id)
    const x = left + (compact ? 40 : 58)
    const size = compact ? 19 : 23
    const mark = route(color)
    const station2 = { id, label: name, x: left, y, color, focus: focused }
    d.stations.push(station2)
    if (i) {
      const prev = d.stations[i - 1]
      const r = edge(g, prev.id, id, mode)
      const ink = step <= at ? route(prev.color) : "var(--secondary)"
      d.tracks.push({ points: [prev, station2], color: prev.color, hidden: r.hidden })
      const end = mode === "usedBy" ? -1 : 1
      rails.push(`<g class="track">
       <path class="journeyLink" d="M${left} ${prev.y} V${y}" fill="none" stroke="${ink}" stroke-width="${compact ? 5 : 6}" ${r.hidden ? 'stroke-dasharray="8 5"' : ""}/>
       <path d="M-6 -3L0 3L6 -3" stroke="${ink}" stroke-width="3.5" fill="none" stroke-linecap="round" transform="translate(${left} ${y - gap / 2}) scale(1 ${end})"/>
       ${compact ? "" : `<text x="${x + 13}" y="${y - gap / 2 + 4}" font-size="13" fill="var(--secondary)">${mode === "usedBy" ? "Cited by" : "Cites"} · ${r.description}${r.hidden ? " via helper" : ""}</text>`}
     </g>`)
    }
    const detail = n.name.split(".").slice(-2).join(".")
    const b = compact ? 31 : 38
    const right = width - (compact ? 10 : 28)
    const available = right - x - (compact ? 28 : 176)
    const label = fitText(name, available, "700 " + (compact ? 18 : 21) + "px " + font)
    const sub = fitText(detail, available, (compact ? 12 : 13) + "px monospace", true)
    const links = g.neighbors(id, mode).length
    stops.push(`<g class="station waypoint ${focused ? "active activeStep" : ""}" role="button" aria-pressed="${focused}" tabindex="0" data-step="${step}" data-id="${esc(id)}" transform="translate(0 ${y})" aria-label="Step ${step + 1}, ${esc(name)}">
    <title>${esc(n.name)}</title>
    <rect x="${left - size - 10}" y="-${b}" height="${2 * b}" width="${right - left + size + 10}" fill="transparent"/>
    <path d="M${left} 0 H${x}" stroke="${mark}" stroke-width="4"/>
    ${focused ? `<circle cx="${left}" r="${size + 6}" fill="var(--paper)" stroke="${mark}" stroke-width="2"/>` : ""}
    <circle cx="${left}" r="${size}" fill="${focused ? mark : "var(--paper)"}" stroke="${mark}" stroke-width="4"/>
    <text x="${left}" y="6.5" font-weight="bold" text-anchor="middle" font-size="19" fill="${focused ? onRoute(color) : "var(--ink)"}">${step + 1}</text>
    <rect class="routeCard" x="${x}" y="-${b}" rx="7" width="${right - x}" height="${2 * b}" stroke="${focused ? mark : "var(--rule)"}" stroke-width="${focused ? 2.5 : 1.5}" fill="${focused ? "var(--soft)" : "var(--panel)"}"/>
    <text x="${x + 14}" y="-3" fill="var(--ink)" font-weight="bold" font-size="${compact ? 18 : 21}">${esc(label)}</text>
    <text x="${x + 14}" y="19" fill="var(--secondary)" font-family="monospace" font-size="${compact ? 12 : 13}">${esc(sub)}</text>
    ${
      compact
        ? ""
        : `<text x="${right - 14}" y="-5" text-anchor="end" font-size="15" font-weight="bold" fill="var(--ink)">${esc(fitText(line?.title ?? n.kind, 132, "700 15px " + font))}</text>
    <text x="${right - 14}" y="18" text-anchor="end" fill="var(--secondary)" font-size="13">${count(links, "link")}</text>`
    }
   </g>`)
  })
  return {
    d,
    svg: `<svg class="diagram itinerary" role="group" aria-label="${esc(t.title)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><g class="tracks">${rails.join("")}</g>${stops.join("")}</svg>`,
    start,
  }
}

// src/chrome.ts
function shell(g) {
  const data = g.data
  const title = data.title ?? data.projects.map((p) => p.title).join(" & ")
  return `<header>
 <button class="brand" data-act="home" title="Return to the atlas">${logo}Proof Atlas</button>
 <button class="project" data-act="scope" aria-label="What’s in this atlas?" title="View indexed builds and modules">${icon("stack", 16)}<span>${esc(title)}</span><small>${count(data.nodes.length, "declaration")}</small></button>
 <div class="spacer"></div>
 ${data.tours?.length || data.comparisons?.length ? button("tours", "Guided tours", icon("book", 18) + " <span>Guided tours</span>", "tool tours") : ""}
 <button class="find" data-act="search" aria-label="Search declarations" aria-keyshortcuts="/">${icon("search", 17)}<span>Find a declaration</span><span class="spacer"></span><kbd>/</kbd></button>
 <button class="tool theme" data-act="theme"></button>
 ${tool("help", "How to read this map", "help", "tool")}</header>
 <main><div class="map"><div class="bar"></div><nav aria-label="Dependency settings"></nav>
 <div class="context"></div>
 <div class="stage" tabindex="0" role="region" aria-label="Proof map. Use arrow keys to pan and plus or minus to zoom."><div class="layer"></div></div>
 <div class="foot"></div><div class="legend" role="group" aria-label="Map key"></div></div>
 <aside aria-label="Selected declaration" tabindex="-1"></aside></main><span class="live" role="status"></span>`
}
var select = (key, label, value, choices) =>
  `<select aria-label="${label}" data-select="${key}">${choices.map(([v, s]) => `<option value="${v}" ${v === value ? "selected" : ""}>${s}</option>`).join("")}</select>`
function settings(relation, levels, breadth) {
  return (
    select(
      "relation",
      "Relationship",
      relation,
      Object.entries(relations).map(([k, v]) => [k, v.label]),
    ) +
    select(
      "levels",
      "Depth",
      String(levels),
      [1, 2, 3, 4, 5].map((i) => [String(i), count(i, "level")]),
    ) +
    select(
      "breadth",
      "Branch size",
      String(breadth),
      [3, 6, 10, 20].map((i) => [String(i), i + " per node"]),
    )
  )
}
function modes(g, layout, overview, guided, strip, planned = false) {
  const reading = g.data.lines.every((l) => l.proof) ? "Proof map" : "Reading map"
  const layouts = [
    ["circle", "Circular"],
    ["tube", "Tube"],
    ["tree", "Tree"],
  ]
  return `<div class="modes" role="group" aria-label="Map view">${guided ? button("exitTour", "End tour", icon("left", 15) + (planned ? " Back" : " Map")) + (planned ? "<b>Planned route</b>" : "<b>Guided tour</b>") : g.data.lines.length ? `<button data-act="network" aria-pressed="${overview}">${icon("tube", 17)}${reading}</button><button data-act="trace" aria-pressed="${!overview}">${icon("tree", 17)}Dependencies</button>` : "<b>Dependencies</b>"}</div>
 <div class="toggle" role="group" aria-label="Layout" ${planned ? "hidden" : ""}>${guided ? `<button data-act="strip" aria-pressed="${strip}">${icon("list", 16)}Route</button>` : ""}${layouts
   .filter(([k]) => k !== "tree" || !overview)
   .map(
     ([k, name]) =>
       `<button data-layout="${k}" aria-label="${name}" aria-pressed="${layout === k && !(guided && strip)}" title="${name} layout">${icon(k, 16)}<span>${name}</span></button>`,
   )
   .join("")}</div>`
}
function context2(g, id, d, filter, relation, guided) {
  const s = g.stops.get(id)
  if (guided) return `${icon("book", 15)}<span>Each numbered step follows a proof reference.</span>`
  if (d.overview && s) {
    if (filter)
      return `<span class="blurb"><strong>${esc(s.line.title)}</strong> · ${s.line.proof ? "Proof references" : "Reading order"} · ${count(s.line.stops.length, "stop")}</span>${button("clearLine", "Show all lines", "Show all " + icon("x", 13))}`
    const allProof = g.data.lines.every((l) => l.proof)
    return `${icon("info", 15)}<span>${allProof ? "Follow each line from its number through proof references." : s.line.proof ? "This line follows theorem references." : "Lines group topics. Open Dependencies to see what Lean uses."}</span>`
  }
  const n = g.neighbors(id, relation).length
  const hidden = d.stations[0].more ?? 0
  return `<span>${n ? esc(relations[relation].help) : esc(relations[relation].empty)}${hidden ? " <strong>" + hidden + " more at root.</strong>" : ""}</span>`
}
function mapKey(g, filter) {
  return (
    button("stops", "Browse map stops", icon("list", 16) + " All stops", "allStops") +
    g.data.lines
      .map(
        (l) =>
          `<button class="${filter && filter !== l.code ? "muted" : ""}" aria-pressed="${filter === l.code}" data-line="${esc(l.code)}" title="${esc(filter === l.code ? "Show all lines" : "Focus on " + l.title)}">${badge(l)}${esc(l.title)}</button>`,
      )
      .join("")
  )
}
function dependencyKey(d) {
  const shared = d.stations.some((s) => s.repeat),
    more = d.stations.some((s) => s.more && !s.repeat),
    via = d.tracks.some((t) => t.hidden)
  if (!d.tracks.length)
    return '<div class="keynote">A leaf can still rely on external constants or axioms.</div>'
  return `<div class="keynote">
   <span><i></i>Direct</span>${via ? '<span><i class="dashed"></i>Via helper</span>' : ""}
   ${shared ? "<span><b>R</b> Repeated</span>" : ""}
   ${more ? "<span><b>+n</b> More links</span>" : ""}
   <button data-act="evidence" class="inlineLink">${icon("stack", 14)} Evidence</button>
 </div>`
}
function foot(d, playing, guided, zoom, proofRoute) {
  const playLabel = playing
    ? "Pause"
    : d.stations.length === 1
      ? "Read Lean"
      : guided
        ? "Play tour"
        : d.overview
          ? proofRoute
            ? "Follow line"
            : "Ride the line"
          : "Follow branch"
  const unique = new Set(d.stations.map((s) => s.id)).size
  const hint = guided
    ? "Step through one branch"
    : d.overview
      ? count(d.stations.length, "stop") + " · Select a stop to inspect it"
      : d.stations.length === 1
        ? "No links in this view"
        : count(unique, "declaration") + " · " + count(d.tracks.length, "link")
  return (
    button("play", playLabel, icon(playing ? "pause" : "play", 15) + playLabel, "play") +
    `<span class="tiny mapHint">${hint}</span><div class="controls" role="group" aria-label="Map controls">${tool("minus", "Zoom out", "minus", "icon")}<output aria-label="Zoom">${Math.round(zoom * 100)}%</output>${tool("plus", "Zoom in", "plus", "icon")}<i></i>${finder(d)}${tool("locate", "Centre selected declaration", "target", "icon")}${tool("save", "Save diagram as SVG", "down", "icon")}</div>`
  )
}
function preferences(pref) {
  return `<div class="options" role="group" aria-label="Map theme">${["system", "light", "dark"].map((v) => `<button data-theme-choice="${v}" aria-pressed="${v === pref}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}</div>`
}
function helpText(pref) {
  return `<h2>How to read Proof Atlas</h2>
 <h3>Map theme</h3><div class="preferences">${preferences(pref)}</div>
 <h3>1 · Start with a question</h3>
 <p>On a reading map a colour groups related ideas. A crossing has no logical meaning. Guided tours and numbered proof lines each follow one chain of exported theorem references.</p>
 <h3>2 · Inspect the claim</h3>
 <p><b>Claim</b> separates parameters, hypotheses and conclusion. Read the given conditions first. Worked examples are recorded evaluations for specific inputs. They illustrate a rule, while the formal statement specifies its scope.</p>
 <h3>3 · Trace the evidence</h3>
 <p>Open <b>Dependencies</b> to see the selected declaration and its references. Read outwards from the filled node. Colours distinguish the first branches. <b>R</b> marks a repeated occurrence, <b>+n</b> counts links omitted at that node. A dashed link passes through hidden declarations.</p>
 <p><b>Proof references</b> follows theorems and axioms in the body. <b>Statement</b> follows names in the type. <b>All references</b> includes definitions too. <b>Used by</b> reverses direction. Select any branch, then open its citation to inspect the exact link.</p>
 <p><b>Lean</b> shows the type, transitive axioms and available source. Inspect the indexed builds to check coverage. Cross-project comparisons are reading aids only.</p>
 ${button("scope", "View indexed builds", icon("stack", 15) + " View indexed builds", "back")}
 <h3>Navigation</h3>
 <p>Drag to pan or pinch to zoom. Focus the map to pan with arrow keys. Use + and − to zoom, 0 to fit, / to search, and Escape to close. Use ← and → to move along a reading line or tour. Choose All stops to browse by question, or expand Details on a phone.</p>
 <div class="jsonIO">${button("load", "Open local atlas JSON", icon("open") + " Open atlas JSON", "back")}${button("json", "Download the indexed declarations", icon("down") + " Save atlas JSON", "back")}<input type="file" accept=".json" hidden></div>
 <p class="note">Exports can include private source and documentation.</p>`
}

// src/reach.ts
function reach(g, id, mode, drawn) {
  const ranks = g.distances(id, mode)
  ranks.delete(id)
  const layers = []
  const modules = /* @__PURE__ */ new Map()
  let omitted = 0
  for (const [key, depth] of ranks) {
    const mod = g.get(key).module
    modules.set(mod, (modules.get(mod) ?? 0) + 1)
    ;(layers[depth - 1] ??= []).push(key)
    if (drawn && !drawn.has(key)) omitted++
  }
  return { ranks, layers, modules, omitted }
}
function evidence(g, id, relation) {
  const n = g.get(id),
    a = assumptions(n)
  return `<h2>Evidence for ${esc(g.label(id))}</h2>
 <code>${esc(n.name)}</code>
 <div class="evidenceScope">
 <details><summary>${a.hypotheses === void 0 ? "Full statement" : count(a.hypotheses, "hypothesis", "hypotheses")}</summary>
 <p>These are the conditions in the type of this result.</p><pre>${esc(n.signature)}</pre></details>
 <details><summary>${count(n.axioms.length, "transitive axiom")}</summary>
 <p>Lean collected these across the dependencies of the selected declaration.</p><pre>${esc(n.axioms.join("\n") || "None listed.")}</pre></details>
 <details><summary>${count(n.external.length, "external name")}</summary>
 <p>These names in the type or body are outside the selected modules. Their own references are outside this diagram.</p><pre>${esc(n.external.join("\n") || "None listed.")}</pre></details>
 </div>
 <div class="space reachHeading"><h3>Across the index</h3><select aria-label="Follow references">${Object.entries(
   relations,
 )
   .map(
     ([key, r]) =>
       `<option value="${key}" ${relation === key ? "selected" : ""}>${r.label}</option>`,
   )
   .join("")}</select></div>
 <div class="reach"></div>
 ${button("scope", "View indexed builds", icon("stack", 15) + " View indexed builds", "back")}`
}
function bindEvidence(shell2, g, id, mode, drawn) {
  const target = shell2.querySelector(".reach")
  const selector = shell2.querySelector(".reachHeading select")
  const refresh = () => {
    const selected = selector.value
    const visible = mode === selected ? drawn : void 0
    const { ranks, layers, modules, omitted } = reach(g, id, selected, visible)
    if (!ranks.size) {
      target.innerHTML = `<p>${relations[selected].empty} Other kinds of references can still matter.</p>`
      return
    }
    const linked = layers[0]
    const peak = layers.reduce((n, row2) => Math.max(n, row2.length), 1)
    const helperCount = linked.filter((k) => edge(g, id, k, selected).hidden).length
    const citations =
      selected === "usedBy"
        ? "Find declarations that cite this one, then follow further citations in reverse."
        : relations[selected].help
    target.innerHTML = `<div class="reachChart"><p>${citations} Each declaration counts once, at its shortest distance. Select a bar to filter the list.</p>
   <div class="reachSummary"><b>${count(ranks.size, "declaration")}</b> in ${count(modules.size, "module")}${visible ? ` · <b>${omitted}</b> outside the diagram` : ""}</div>
   <div class="hops" role="group" aria-label="Choose a distance">
   ${layers
     .map((row2, i) => {
       const on = visible ? row2.filter((k) => visible.has(k)).length : row2.length
       const label = count(i + 1, "link")
       return `<button data-rank="${i + 1}" aria-pressed="false" aria-label="${label}, ${count(row2.length, "declaration")}${visible ? ", " + on + " in the diagram" : ""}">
        <span>${label}</span><span class="ruler"><i style="width:${(100 * row2.length) / peak}%"><i style="width:${(100 * on) / row2.length}%"></i></i></span>
        <b>${row2.length}</b></button>`
     })
     .join("")}
   </div>
   <div class="reachKey">${visible ? "<span>In diagram</span><span>Outside diagram</span>" : "Count by shortest distance"}</div>
   <details class="firstLinks"><summary>Inspect ${count(linked.length, "first-step reference")}</summary></details>
   </div><div class="reachList"><div class="reachFilters"><select aria-label="Filter reachable modules"><option value="">All modules</option>${[
     ...modules.entries(),
   ]
     .sort(([a], [b]) => a.localeCompare(b, "en"))
     .map(([m, n]) => `<option value="${esc(m)}">${esc(m)} · ${n}</option>`)
     .join("")}</select>
    ${omitted ? '<button class="tiny" data-omitted aria-pressed="false">Outside diagram</button>' : ""}
   </div>
   <div class="reachFound space"><span role="status"></span><button class="inlineLink" data-reset hidden>Show all</button></div>
   <div class="destinations"></div>
   <p class="note">Choose a destination to follow a shortest path. A link through hidden helpers counts as one step. ${helperCount ? count(helperCount, "first link") + (helperCount === 1 ? " passes" : " pass") + " through hidden helpers. " : ""}</p></div>`
    const links = target.querySelector(".firstLinks")
    links.ontoggle = () => {
      if (links.open && !links.querySelector(".reference"))
        links.insertAdjacentHTML(
          "beforeend",
          linked.map((k) => reference(g, { path: [id, k], mode: selected })).join(""),
        )
    }
    const all = [...ranks.keys()]
    const list2 = target.querySelector(".destinations")
    const module = target.querySelector(".reachFilters select")
    const reset = target.querySelector("[data-reset]")
    const outside = target.querySelector("[data-omitted]")
    const buttons = Array.from(target.querySelectorAll("[data-rank]"))
    let depth = 0,
      onlyOutside = false
    function show() {
      const keys = all.filter(
        (k) =>
          (!depth || ranks.get(k) === depth) &&
          (!onlyOutside || !visible?.has(k)) &&
          (!module.value || g.get(k).module === module.value),
      )
      target.querySelector(".reachFound span").textContent =
        count(keys.length, "destination") + (depth ? " at " + count(depth, "link") : "")
      reset.hidden = !(depth || onlyOutside || module.value)
      outside?.setAttribute("aria-pressed", String(onlyOutside))
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(depth === i + 1)))
      list2.innerHTML = keys.length
        ? ""
        : "<p>No matches. Select another distance or show all destinations.</p>"
      list2.scrollTop = 0
      let at = 0
      function more() {
        const batch = keys.slice(at, at + 30)
        list2.querySelector(".loadMore")?.remove()
        list2.insertAdjacentHTML(
          "beforeend",
          batch
            .map((k) => {
              const hops2 = ranks.get(k),
                n = g.get(k)
              const direct = hops2 === 1 ? edge(g, id, k, selected) : void 0
              const info = [
                count(hops2, "link"),
                direct?.description,
                direct?.hidden ? "via helper" : "",
                visible && !visible.has(k) ? "outside diagram" : "",
              ].filter(Boolean)
              return `<button class="row destination" data-walk="${esc(k)}" data-mode="${selected}"><div>${esc(g.label(k))}<small>${esc(n.name)}</small><small>${esc(info.join(" · "))}</small></div>${icon("arrow", 16)}</button>`
            })
            .join(""),
        )
        at += batch.length
        if (at < keys.length) {
          const button2 = document.createElement("button")
          button2.className = "back loadMore"
          button2.textContent = "Show " + Math.min(keys.length - at, 30) + " more"
          button2.onclick = () => {
            const before = at
            more()
            list2.querySelectorAll(".destination")[before]?.focus()
          }
          list2.append(button2)
        }
      }
      more()
    }
    buttons.forEach(
      (b, i) =>
        (b.onclick = () => {
          depth = depth === i + 1 ? 0 : i + 1
          show()
        }),
    )
    if (outside)
      outside.onclick = () => {
        onlyOutside = !onlyOutside
        show()
      }
    module.onchange = show
    reset.onclick = () => {
      depth = 0
      module.value = ""
      onlyOutside = false
      show()
      module.focus()
    }
    show()
  }
  selector.onchange = refresh
  refresh()
}

// src/scope.ts
function indexScope(g) {
  const projects = g.data.projects.map((p) => {
    const modules = new Map(p.modules.map((m) => [m, []]))
    const nodes = g.data.nodes.filter((n) => n.id.startsWith(p.id + "/"))
    let theorems = 0,
      incomplete = 0,
      additional = 0
    for (const n of nodes) {
      if (!modules.has(n.module)) modules.set(n.module, [])
      modules.get(n.module).push(n)
      if (n.kind !== "theorem") continue
      theorems++
      const a = assumptions(n)
      if (a.incomplete) incomplete++
      if (a.other.length) additional++
    }
    const rows = [...modules]
      .map(([name, ds]) => ({
        name,
        total: ds.length,
        theorems: ds.filter((n) => n.kind === "theorem").length,
      }))
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "en"))
    return { p, total: nodes.length, theorems, incomplete, additional, rows }
  })
  return projects
}
function scope(g) {
  const index = indexScope(g)
  return `<h2>What’s in this atlas?</h2>
 <p>${count(g.stops.size, "map stop")} out of <strong>${count(g.data.nodes.length, "indexed declaration")}</strong>. ${index.length > 1 ? "Each project was built separately. " : ""}Counts cover the selected modules and their indexed imports. They measure the size of this snapshot.</p>
 ${index
   .map(({ p, total, theorems, incomplete, additional, rows }) => {
     const max = Math.max(1, rows[0]?.total ?? 0)
     const explore = (name, kind = "", audit = "") =>
       `<button class="inlineLink" data-project="${esc(p.id)}" data-kind="${kind}" data-audit="${audit}">${name} ${icon("arrow", 14)}</button>`
     return `<section class="build">
 <div class="space"><h2>${esc(p.title)}</h2><span class="tiny">Lean ${esc(p.lean)}</span></div>
 <div class="revision"><span>Revision</span> <code>${esc(p.revision ?? "Not recorded")}</code></div>
 <div class="metrics">${explore(count(total, "declaration"))}${explore(count(theorems, "theorem"), "theorem")}</div>
 ${incomplete ? explore(count(incomplete, "theorem") + " with sorryAx", "theorem", "incomplete") : ""}
 ${additional ? explore(count(additional, "theorem") + " with additional axioms", "theorem", "other") : ""}
 <details><summary>Browse ${count(rows.length, "module")}</summary>
 <div class="moduleHeader">Module <span>Theorems / total</span></div>
 ${rows.map((r) => `<button class="moduleEntry" data-project="${esc(p.id)}" data-module="${esc(r.name)}" ${r.total ? "" : "disabled"}><span>${esc(r.name)}</span><span>${r.theorems} / ${r.total}</span><i style="width:${(r.total / max) * 100}%"><i style="width:${(r.theorems / Math.max(1, r.total)) * 100}%"></i></i></button>`).join("")}
 </details></section>`
   })
   .join("")}
 <h3>How to interpret these counts</h3>
 <p>A theorem may have hypotheses or depend on axioms. Open <b>Claim</b> to see its conditions and <b>Lean</b> for the transitive axiom list. A reference outside this index can still matter to the proof.</p>
 <p>Scope comes from the loaded file. The viewer does not run the Lean kernel, check unindexed modules or establish correspondence with deployed code.</p>`
}

// src/location.ts
function fragment(p) {
  const h = new URLSearchParams({
    id: p.id,
    layout: p.layout,
    view: p.overview ? "network" : "proof",
    relation: p.relation,
  })
  if (p.trip) {
    h.set("from", p.trip.from)
    h.set("to", p.trip.to)
    h.set("relation", p.trip.mode)
  } else if (p.tourIndex >= 0) {
    if (!p.strip) h.set("tourView", "map")
    h.set("tour", String(p.tourIndex))
    h.set("step", String(p.stepIndex))
  }
  if (!p.overview && p.passage) {
    for (const prev of p.passage.path.slice(0, -1)) h.append("via", prev)
    h.set("by", p.passage.mode)
  }
  if (p.relation === "usedBy" && p.outgoing && p.outgoing !== "proof") h.set("out", p.outgoing)
  if (p.tab !== "uses") h.set("tab", p.tab)
  if (p.levels !== 2) h.set("depth", String(p.levels))
  if (p.breadth !== 6) h.set("breadth", String(p.breadth))
  if (p.filter) h.set("line", p.filter)
  if (p.opt) h.set("example", String(p.opt))
  return "#" + h.toString()
}
function readFragment(g, hash) {
  const h = new URLSearchParams(hash.replace(/^#/, ""))
  const id = h.get("id")
  if (!id || !g.byId.has(id)) return
  const stop = g.stops.get(id)
  const lay = h.get("layout")
  const layout = lay === "tree" || lay === "tube" ? lay : "circle"
  let overview = h.get("view") === "network" && !!stop && layout !== "tree"
  const rel = h.get("relation")
  const mode = rel === "all" || rel === "type" || rel === "usedBy" ? rel : "proof"
  const trip = { from: h.get("from") ?? "", to: h.get("to") ?? "", mode }
  const index = plan(g, trip)?.steps.findIndex((s) => s.id === id) ?? -1
  const walking = index >= 0
  overview = overview || walking
  const relation = overview ? "proof" : mode
  const parents = h.getAll("via")
  const by = h.get("by")
  const path2 = [...parents, id]
  const out = h.get("out")
  let passage
  if (
    !overview &&
    parents.length > 0 &&
    parents.length <= 5 &&
    (by === "type" || by === "all" || by === "proof" || by === "usedBy") &&
    parents.every((p, j2) => g.byId.has(p) && g.neighbors(p, by).includes(path2[j2 + 1]))
  )
    passage = { path: path2, mode: by }
  const tab = h.get("tab")
  const i = Number(h.get("tour")),
    j = Number(h.get("step"))
  const onTour =
    overview && !walking && h.has("tour") && h.has("step") && g.data.tours?.[i]?.steps[j]?.id === id
  const opt = Number(h.get("example"))
  const levels = Number(h.get("depth")),
    breadth = Number(h.get("breadth"))
  return {
    id,
    layout,
    overview,
    relation,
    passage,
    outgoing: relation !== "usedBy" ? relation : out === "all" || out === "type" ? out : "proof",
    tab:
      tab === "lean" || tab === "claim" || tab === "incoming"
        ? tab
        : relation === "usedBy"
          ? "incoming"
          : "uses",
    levels: [1, 2, 3, 4, 5].includes(levels) ? levels : 2,
    breadth: [3, 6, 10, 20].includes(breadth) ? breadth : 6,
    filter:
      !walking && !onTour && overview && h.get("line") === stop?.line.code ? stop.line.code : "",
    tourIndex: onTour ? i : -1,
    stepIndex: walking ? index : onTour ? j : 0,
    trip: walking ? trip : void 0,
    strip: walking || h.get("tourView") !== "map",
    opt: stop?.stop.exercise?.rows[opt] ? opt : 0,
  }
}

// src/poster.ts
var ns = "http://www.w3.org/2000/svg"
var shorten = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s)
function poster(g, layout = "circle", theme = "light") {
  const { lines, projects } = g.data
  if (!lines.length) throw Error("Add reading lines or call autoMap before exporting a poster")
  const plan2 = network(lines, layout)
  const paper = document.createElementNS(ns, "svg")
  const width = Math.max(1380, plan2.width + 360),
    height = Math.max(970, plan2.height + 210, lines.length * 79 + 345)
  const keyX = width - 282,
    foot2 = height - 80
  const title = g.data.title ?? projects.map((p) => p.title).join(" & ")
  const allProof = lines.every((l) => l.proof)
  const revision = projects
    .map((p) => p.title + "  " + (p.revision?.slice(0, 8) ?? "Lean " + p.lean))
    .join("     /     ")
  paper.setAttribute("width", String(width))
  paper.setAttribute("height", String(height))
  paper.setAttribute("viewBox", "0 0 " + width + " " + height)
  paper.setAttribute("role", "img")
  const key = lines
    .map((l, i) => {
      const names = [
        ...new Set(l.stops.map((s) => projects.find((p) => s.id.startsWith(p.id + "/")).title)),
      ]
      return `<g transform="translate(0 ${i * 79})">
  <path d="M0 14h52" stroke="${route(l.color)}" stroke-width="7" stroke-linecap="round"/>
  <circle cx="17" cy="14" r="17" fill="${route(l.color)}"/><text x="17" y="20" text-anchor="middle" fill="${onRoute(l.color)}" font-size="17" font-weight="bold">${esc(shorten(l.code, 2))}</text>
  <circle cx="52" cy="14" r="6.5" fill="var(--paper)" stroke="${route(l.color)}" stroke-width="3"/>
  <text x="74" y="13" font-size="20" font-weight="bold">${esc(shorten(l.title, 17))}</text>
  <text x="74" y="36" font-size="15" fill="var(--secondary)">${esc(shorten(names.join(" / "), 17))} · ${l.stops.length} stops</text></g>`
    })
    .join("")
  const diagram = drawing(plan2, g, "", "")
  paper.innerHTML = `<title>Proof Atlas · ${esc(title)}</title>
 <rect width="100%" height="100%" fill="var(--paper)"/>
 <rect width="100%" height="94" fill="#000"/>
 <g transform="translate(36 26) scale(1.15)">${logo}</g>
 <text x="95" y="60" fill="white" font-size="34" font-weight="bold" letter-spacing="-1.2">Proof Atlas</text>
 <path d="M304 29v40" stroke="#74819b"/>
 <text x="333" y="57" fill="#eee" font-size="26">${esc(shorten(title, 45))}</text>
 <text x="${width - 40}" y="56" fill="#fff" text-anchor="end" font-size="16" font-weight="bold" letter-spacing="2">${layout === "circle" ? "CIRCULAR" : "SCHEMATIC"} MAP</text>
 <g transform="translate(${(width - 320 - plan2.width) / 2} ${94 + (foot2 - 94 - plan2.height) / 2})">${diagram}</g>
 <path d="M${keyX - 31} 139V${foot2 - 44}" stroke="var(--rule)" stroke-width="1.5"/>
 <g transform="translate(${keyX} 160)">
 <text font-size="15" font-weight="bold" fill="var(--secondary)" letter-spacing="2">${allProof ? "PROOF PATHS" : "READING LINES"}</text>
 <g transform="translate(0 48)">${key}</g>
 <text y="${lines.length * 79 + 55}" font-size="17" font-weight="bold">${plan2.stations.length} stops · ${lines.length} lines</text></g>
 <path d="M35 ${foot2}H${width - 35}" stroke="var(--rule)"/>
 <text x="36" y="${foot2 + 34}" font-size="16" font-weight="bold">${allProof ? "Each line follows theorem references, starting at its number." : "Follow each colour to learn a topic. Use the interactive tree to check what each proof relies on."}</text>
 <text x="36" y="${foot2 + 58}" font-size="15" fill="var(--secondary)">${esc(shorten(revision, 96))}</text>
 <text x="${width - 38}" y="${foot2 + 47}" text-anchor="end" font-size="15" fill="var(--secondary)">${g.data.nodes.length.toLocaleString("en")} indexed declarations</text>`
  paper.setAttribute("fill", "var(--ink)")
  paper.setAttribute("style", tokens(theme, lines))
  paper.style.fontFamily = font
  const svg = paper.querySelector(".diagram")
  svg.style.width = plan2.width + "px"
  svg.style.height = plan2.height + "px"
  svg.setAttribute("width", String(plan2.width))
  svg.setAttribute("height", String(plan2.height))
  svg.querySelectorAll(".station").forEach((el) => {
    const url = g.get(el.dataset.id).url
    if (!url) return
    const link = document.createElementNS(ns, "a")
    link.setAttribute("href", url)
    link.setAttribute("rel", "noopener noreferrer")
    link.setAttribute("target", "_blank")
    el.replaceWith(link)
    link.append(el)
  })
  const style = document.createElementNS(ns, "style")
  style.textContent = mapStyle
  paper.prepend(style)
  return new XMLSerializer().serializeToString(paper)
}

// src/search.ts
var searchBox = `<h2>Find a declaration</h2><div class="query">${icon("search", 22)}<input type="search" placeholder="Search by name, concept or module" aria-label="Search by name, concept or module" aria-controls="matches" autocomplete="off"></div>
<div class="filters">
<select aria-label="Project"></select>
<select aria-label="Module"></select>
<select aria-label="Declaration kind"></select>
<select aria-label="Axioms"><option value="">All axioms</option><option value="incomplete">Uses sorryAx</option><option value="other">Additional axioms</option><option value="none">No axioms listed</option></select>
</div>
<div class="space tiny"><span class="total" role="status"></span><button class="inlineLink" type="button" data-act="clearSearch">Clear filters</button></div>
<div class="results" id="matches"></div>`
function bindSearch(shell2, g, initial = {}, exclude) {
  const input = shell2.querySelector("input")
  const results = shell2.querySelector(".results")
  const [project, module, kind, audit] = Array.from(shell2.querySelectorAll("select"))
  const option = (value, label = value) => `<option value="${esc(value)}">${esc(label)}</option>`
  project.innerHTML =
    option("", "All projects") + g.data.projects.map((p) => option(p.id, p.title)).join("")
  project.hidden = g.data.projects.length === 1
  kind.innerHTML =
    option("", "All kinds") +
    [...new Set(g.data.nodes.map((n) => n.kind))]
      .sort()
      .map((k) => option(k, k[0].toUpperCase() + k.slice(1)))
      .join("")
  const total = shell2.querySelector(".total")
  const clear = shell2.querySelector("[data-act=clearSearch]")
  const batch = 35
  const passed = (n) => {
    if (audit.value === "none") return n.axioms.length === 0
    if (audit.value === "incomplete") return assumptions(n).incomplete
    if (audit.value === "other") return assumptions(n).other.length > 0
    return true
  }
  function update() {
    const matches = g
      .search(input.value)
      .filter(
        (n) =>
          n.id !== exclude &&
          (!project.value || n.id.startsWith(project.value + "/")) &&
          (!kind.value || kind.value === n.kind) &&
          (!module.value || module.value === n.module) &&
          passed(n),
      )
    total.textContent =
      matches.length.toLocaleString("en") +
      (matches.length === 1 ? " declaration" : " declarations")
    clear.hidden = !(input.value || project.value || module.value || kind.value || audit.value)
    results.replaceChildren()
    input.removeAttribute("aria-activedescendant")
    if (!matches.length) {
      results.insertAdjacentHTML("beforeend", "<p>Try a shorter name or widen the filters.</p>")
      return
    }
    let at = 0
    function more() {
      const part = matches.slice(at, at + batch)
      results.querySelector(".loadMore")?.remove()
      results.insertAdjacentHTML(
        "beforeend",
        part
          .map((n, i) => row(g, n.id).replace("<button ", '<button id="match-' + (at + i) + '" '))
          .join(""),
      )
      at += part.length
      if (at < matches.length) {
        const next = document.createElement("button")
        next.className = "loadMore back"
        next.textContent = "Show " + Math.min(batch, matches.length - at) + " more"
        next.onclick = more
        results.append(next)
      }
    }
    more()
    results.querySelector(".row")?.classList.add("selected")
    input.setAttribute("aria-activedescendant", "match-0")
  }
  function selectProject() {
    const names = new Set(
      g.data.nodes
        .filter((n) => !project.value || n.id.startsWith(project.value + "/"))
        .map((n) => n.module),
    )
    module.innerHTML =
      option("", "All modules (" + names.size + ")") +
      [...names]
        .sort()
        .map((n) => option(n))
        .join("")
    update()
  }
  project.onchange = selectProject
  audit.onchange = kind.onchange = module.onchange = input.oninput = update
  input.onkeydown = (ev) => {
    const old = results.querySelector(".selected")
    if (!old) return
    if (ev.isComposing) return
    if (ev.key === "Enter") {
      ev.preventDefault()
      old.click()
    }
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault()
      const down = ev.key === "ArrowDown"
      if (down && old.nextElementSibling?.matches(".loadMore"))
        results.querySelector(".loadMore")?.click()
      const next = down ? old.nextElementSibling : old.previousElementSibling
      if (next?.matches(".row")) {
        old.classList.remove("selected")
        next.classList.add("selected")
        input.setAttribute("aria-activedescendant", next.id)
        next.scrollIntoView({ block: "nearest" })
      }
    }
  }
  clear.onclick = () => {
    project.value = kind.value = audit.value = input.value = ""
    selectProject()
    input.focus()
  }
  project.value = initial.project ?? ""
  input.value = initial.query ?? ""
  kind.value = initial.kind ?? ""
  audit.value = initial.audit ?? ""
  selectProject()
  if (initial.module) {
    module.value = initial.module
    update()
  }
  input.focus()
  return () => ({
    project: project.value,
    kind: kind.value,
    module: module.value,
    audit: audit.value,
    query: input.value,
  })
}

// src/highlight.ts
function highlight(root, draw, g, node, mode = "proof") {
  const stations = Array.from(root.querySelectorAll(".station"))
  const tracks = Array.from(root.querySelectorAll(".track"))
  const rows = Array.from(root.querySelectorAll("aside .row"))
  const item = node?.closest(".station,aside .row,[data-line]")
  const id = item?.dataset.id,
    code = item?.dataset.line ?? (id ? g.stops.get(id)?.line.code : void 0)
  const active = stations.findIndex((s) => s === item)
  const selected =
    active >= 0
      ? active
      : draw.stations.findIndex(
          (s) =>
            s.id === id && (draw.overview || (s.parent === 0 && item?.dataset.reference === mode)),
        )
  const hint = root.querySelector(".mapHint")
  if (!hint.dataset.hint) hint.dataset.hint = hint.textContent ?? ""
  let preview = hint.dataset.hint
  const keep = /* @__PURE__ */ new Set(),
    paths = /* @__PURE__ */ new Set()
  if (draw.overview && code) {
    const line = g.data.lines.findIndex((l) => l.code === code)
    paths.add(line)
    draw.stations.forEach((s, i) => {
      if (g.stops.get(s.id)?.line.code === code) keep.add(i)
    })
  } else if (!draw.overview && selected > 0) {
    const indices = ancestry(draw, selected)
    for (const i of indices) {
      keep.add(i)
      if (i > 0) paths.add(i - 1)
    }
    const parent = draw.stations[indices.at(-2)]
    const r = edge(g, parent.id, draw.stations[selected].id, mode)
    preview =
      g.label(r.owner) +
      " cites " +
      g.label(r.target) +
      " · " +
      r.description +
      (r.hidden ? " via helper" : "")
  }
  if (hint.textContent !== preview) {
    hint.textContent = preview
    hint.title = preview
    hint.classList.toggle("inspecting", selected > 0 && !draw.overview)
  }
  const branch = draw.stations[selected >= 0 ? ancestry(draw, selected)[1] : -1]
  stations.forEach((s, i) => {
    s.classList.toggle("quiet", keep.size > 0 && !keep.has(i))
    s.classList.toggle("linked", selected === i)
  })
  tracks.forEach((s, i) => s.classList.toggle("quiet", paths.size > 0 && !paths.has(i)))
  rows.forEach((el) =>
    el.classList.toggle(
      "linked",
      draw.overview
        ? el.dataset.id === id
        : el.dataset.id === branch?.id && el.dataset.reference === mode,
    ),
  )
}

// src/planner.ts
function hops(g, steps, mode) {
  return steps
    .map((id, i) => {
      const n = g.get(id),
        s = g.stops.get(id)
      const via = i ? edge(g, steps[i - 1], id, mode) : void 0
      const note = s?.stop.text ?? g.notes.get(id)?.text ?? n.doc
      const label = via
        ? (mode === "usedBy" ? "Cited by" : "Cites") +
          " · " +
          via.description +
          (via.hidden ? " · via helper" : "")
        : "Start"
      return `<button class="hop" data-id="${esc(id)}" style="--line:${route(s?.line.color ?? "#192c4c")}"><span class="barline"></span><div>${esc(g.label(id))} <small>${esc(label)}</small><p>${esc(note || n.claim || n.signature)}</p><small>${esc(n.name)}</small></div>${icon("arrow", 16)}</button>`
    })
    .join("")
}
function planner(shell2, g, id, initial) {
  shell2.insertAdjacentHTML(
    "beforeend",
    `<h2>Plan a route</h2><p>Find the shortest chain from <strong>${esc(g.label(id))}</strong> through the indexed declarations. Each compressed helper chain counts as one link.</p>
 <div class="plan"><label>Travel along</label><select aria-label="Route direction">${Object.entries(
   relations,
 )
   .map(([k, v]) => `<option value="${k}">${v.label}</option>`)
   .join("")}</select></div>
 <div class="query">${icon("search", 18)}<input type="search" placeholder="Choose a destination" aria-label="Destination"></div>
 <div class="optionsList"></div><div class="planline"></div>`,
  )
  const input = shell2.querySelector("input"),
    selector = shell2.querySelector("select")
  const out = shell2.querySelector(".optionsList"),
    route2 = shell2.querySelector(".planline")
  selector.value = initial
  let dist
  const mode = () => selector.value
  function refresh() {
    const matches = (
      input.value.trim()
        ? g.search(input.value).map((n) => n.id)
        : [...dist.keys()].sort((a, b) => dist.get(b) - dist.get(a))
    ).filter((x) => x !== id && dist.has(x))
    route2.innerHTML = ""
    out.innerHTML = `<p class="note">${matches.length} reachable ${matches.length === 1 ? "destination" : "destinations"}${matches.length > 12 ? " · showing 12" : ""}${!matches.length ? " · Try a different direction or a shorter name." : ""}</p><div class="pathOptions">${matches
      .slice(0, 12)
      .map(
        (x) =>
          `<button data-destination="${esc(x)}" title="${esc(g.get(x).name)}">${esc(g.label(x))} · ${dist.get(x)}</button>`,
      )
      .join("")}</div>`
  }
  function reset() {
    dist = g.distances(id, mode())
    refresh()
  }
  input.oninput = refresh
  input.onkeydown = (ev) => {
    if (ev.key === "Enter" && !ev.isComposing) {
      ev.preventDefault()
      out.querySelector("button")?.click()
    }
  }
  selector.onchange = reset
  out.onclick = (ev) => {
    const key = ev.target.closest("button")?.dataset.destination
    if (!key) return
    input.value = g.label(key)
    out.innerHTML = ""
    const steps = g.path(id, key, mode())
    route2.innerHTML =
      `<div class="space"><p class="note">${count(steps.length, "stop")} · ${count(steps.length - 1, "link")}</p><button class="nextStep" data-walk="${esc(key)}" data-mode="${mode()}">Walk this route ${icon("arrow", 16)}</button></div><div>` +
      hops(g, steps, mode()) +
      "</div>"
    route2.querySelector("[data-walk]")?.focus()
  }
  reset()
  input.focus()
}

// src/compare.ts
var aspects = ["Result", "Inputs", "Axioms", "Full type"]
function inputs(n) {
  const group = (xs) =>
    xs
      .map((b) => `<div class="binding"><b>${esc(b.label)}</b><code>${esc(b.type)}</code></div>`)
      .join("")
  if (!n.logic) return "<p>See Full type for this declaration’s inputs.</p>"
  const hypotheses = n.binders?.filter((b) => b.hypothesis) ?? []
  const params = n.binders?.filter((b) => !b.hypothesis) ?? []
  return (
    (hypotheses.length ? group(hypotheses) : "<p>No separate hypotheses in this statement.</p>") +
    (params.length
      ? `<details><summary>${count(params.length, "parameter")}</summary>${group(params)}</details>`
      : "")
  )
}
function endpoint(g, id) {
  const n = g.get(id)
  const project = g.data.projects.find((p) => id.startsWith(p.id + "/"))
  const stop = g.stops.get(id)?.stop
  const prose =
    stop?.text ||
    g.notes.get(id)?.text ||
    n.doc.trim().replaceAll("**", "").replaceAll(String.fromCharCode(96), "")
  const given = g.reading(id)?.given
  const what = n.logic ? conclusion(n.logic) : `<pre>${esc(n.claim || n.signature)}</pre>`
  const hs = n.binders?.filter((b) => b.hypothesis).length
  const flags = n.axioms.includes("sorryAx") ? '<b class="missingProof">Uses sorryAx</b>' : ""
  return `<article>
    <h3>${esc(project.title)} <small>Lean ${esc(project.lean)}</small></h3>
    ${row(g, id)}
    <div class="pairFacts">${n.logic && hs != null ? count(hs, "hypothesis", "hypotheses") + " · " : ""}${count(n.axioms.length, "transitive axiom")} ${flags}</div>
    <div data-aspect="0">${prose ? "<p>" + esc(prose) + "</p>" : ""}${what}</div>
    <div data-aspect="1" hidden>${given ? "<p>" + esc(given) + "</p>" : ""}${inputs(n)}</div>
    <div data-aspect="2" hidden>${axioms(n)}</div>
    <div data-aspect="3" hidden><pre>${esc(n.signature)}</pre></div>
  </article>`
}
function comparison(g, { title, text, ids }) {
  const same = ids[0].split("/")[0] === ids[1].split("/")[0]
  const boundary = same
    ? "Each statement has its own assumptions."
    : "These claims come from separate builds."
  return `<h2>${esc(title)}</h2>
  ${text ? "<p>" + esc(text) + "</p>" : ""}
  <p class="note">${boundary} This comparison supplies no equivalence theorem.</p>
  <div class="pairControls">
   <div role="group" aria-label="Compare declarations by">
    ${aspects.map((a, i) => `<button data-compare-by="${i}" aria-pressed="${i === 0}">${a}</button>`).join("")}
   </div>
   <button class="inlineLink" data-pair="${esc(ids[0])}">Change second declaration ${icon("search", 15)}</button>
  </div>
  <div class="endpoints">${ids.map((id) => endpoint(g, id)).join("")}</div>
  <p class="note">Select a declaration above to inspect it in the explorer.</p>`
}
function chooseAspect(shell2, index) {
  for (const btn of shell2.querySelectorAll("[data-compare-by]"))
    btn.setAttribute("aria-pressed", String(btn.dataset.compareBy === index))
  for (const box of shell2.querySelectorAll("[data-aspect]"))
    box.hidden = box.dataset.aspect !== index
}

// src/tours.ts
function catalogue(g) {
  return (
    `<h2>Guided tours</h2><p>Start with a question. Follow one chain of lemmas through the compiled proof. The other branches remain available under Uses.</p>` +
    (g.data.tours ?? [])
      .map((t, i) => {
        const codes = [...new Set(t.steps.map((x) => g.stops.get(x.id)?.line).filter(Boolean))]
        return `<button class="tourOption" data-tour="${i}"><div><span class="caps">${codes.map((l) => `<i class="swatch" style="background:${route(l.color)}"></i>`).join(" ")} ${t.steps.length} stops</span><b>${esc(t.title)}</b><small>${esc(t.intro)}</small></div>${icon("arrow")}</button>`
      })
      .join("") +
    (g.data.comparisons?.length
      ? `<h3>Compare models</h3><p>Two related claims, proved independently.</p>` +
        g.data.comparisons
          .map(
            (c, i) =>
              `<button class="tourOption" data-compare="${i}"><b>${esc(c.title)}</b>${icon("link")}</button>`,
          )
          .join("")
      : "")
  )
}
function quiz(tour, chosen) {
  const q = tour.checkpoint
  if (!q) return ""
  const answered = chosen != null,
    correct = chosen === q.answer
  return `<section class="quiz">
 <h3>Check your understanding</h3>
 <p>${esc(q.question)}</p>
 <div class="answers" role="group" aria-label="Possible answers">
 ${q.options.map((answer, i) => `<button data-answer="${i}" aria-pressed="${i === chosen}" class="${i === chosen ? (correct ? "right" : "wrong") : ""}"><b>${i === chosen ? icon(correct ? "check" : "x", 15) : String.fromCharCode(65 + i)}</b> ${esc(answer)}</button>`).join("")}
 </div>
 <div role="status">${answered ? `<p class="feedback"><b>${correct ? "Correct." : "Try again."}</b> ${esc(q.explanation)}</p>` : ""}</div>
 </section>`
}
function guideBox(tour, index, planned = false, chosen) {
  const last = index === tour.steps.length - 1
  return `<div class="story">
 <div class="space"><span class="caps">${planned ? "Planned route" : "Guided tour"} · ${cap(index + 1)} of ${cap(tour.steps.length)}</span>${tool("exitTour", "End tour", "x")}</div>
 <h2>${esc(tour.title)}</h2>
 <div class="steps">${tour.steps.map((_, i) => `<button aria-label="Step ${i + 1}" ${i === index ? 'aria-current="step"' : ""} data-step="${i}" class="${i <= index ? "lit" : ""}"></button>`).join("")}</div>
 <p>${esc(tour.steps[index].why)}</p>
 <div class="space">${index ? button("tourPrev", "Previous step", icon("left", 15) + " Back", "tiny") : planned ? button("exitTour", "End route", icon("left", 15) + " Back", "tiny") : button("tours", "All tours", icon("list", 15) + " All tours", "tiny")}
 ${button(last ? "finishTour" : "tourNext", last ? "Finish tour" : "Next step", last ? (planned ? "Explore destination " : "Explore proof ") + icon("tree", 15) : "Next step " + icon("arrow", 15), "nextStep")}</div>${last ? quiz(tour, chosen) : ""}</div>`
}
function journey(d, g, t, at) {
  const stops = t.steps.map((step) => d.stations.find((n) => n.id === step.id))
  const segments = stops
    .slice(1)
    .map((b, i) => {
      const a = stops[i],
        dx = b.x - a.x,
        dy = b.y - a.y
      const k = Math.abs(dx) > Math.abs(dy)
      const mid = { x: k ? a.x + dx * 0.55 : a.x, y: k ? a.y : a.y + dy * 0.55 }
      const c = path([a, mid, b], 18)
      return `<path fill="none" stroke="var(--paper)" stroke-width="14" d="${c}"/><path class="journeyLink" fill="none" stroke="${i < at ? "var(--ink)" : "var(--secondary)"}" stroke-width="6" stroke-dasharray="${i < at ? "none" : "8 6"}" d="${c}"/>`
    })
    .join("")
  const markers = stops
    .map(
      (s, i) =>
        `<g class="waypoint ${i === at ? "activeStep" : ""}" data-step="${i}" tabindex="0" role="button" aria-label="${esc(g.label(s.id))}" transform="translate(${s.x} ${s.y})"><circle r="${i === at ? 19 : 14}" fill="${i === at ? route(s.color) : "var(--ink)"}" stroke="var(--paper)" stroke-width="3"/><text y="5" text-anchor="middle" font-size="15" font-weight="700" fill="${i === at ? onRoute(s.color) : "var(--inverse)"}">${i + 1}</text></g>`,
    )
    .join("")
  return { segments, markers }
}

// src/view.ts
function mount(host, data, options = {}) {
  const dom = host.shadowRoot ?? host.attachShadow({ mode: "open" })
  let g = new Graph(data),
    lines = data.lines
  const $ = (q) => dom.querySelector(q)
  const first = () =>
    lines[0]?.stops[lines[0].proof ? 0 : Math.min(4, lines[0].stops.length - 1)].id ??
    data.nodes.find((n) => n.kind === "theorem" && g.neighbors(n.id).length > 0)?.id ??
    data.nodes[0].id
  let id = options.start ?? first(),
    layout = options.layout ?? "circle"
  let overview =
      !!lines.length &&
      g.stops.has(id) &&
      layout !== "tree" &&
      !(lines.length === 1 && lines[0].proof && !options.layout),
    tab = "uses",
    relation = "proof"
  let tourIndex = -1,
    stepIndex = 0
  let trip,
    planned,
    strip = true,
    offset = 0,
    windowSize = routeWindow(0, 0)
  const tour = () => planned ?? data.tours?.[tourIndex]
  const answers = /* @__PURE__ */ new Map()
  function endWalk() {
    tourIndex = -1
    planned = trip = void 0
    strip = true
    offset = 0
  }
  let filter = "",
    opt = 0,
    levels = 2,
    breadth = 6,
    d,
    trail = [],
    passage,
    outgoing = "proof",
    mapLayout = layout === "tree" ? "circle" : layout,
    proofLayout = layout === "tree" || overview ? "tree" : layout,
    mapStop,
    mapFilter = "",
    preference = "system",
    searchState,
    previousSearch,
    returnFocus,
    sourceReturn,
    playing = false,
    session = 0
  let zoom = 1,
    tx = 0,
    ty = 0,
    down = false,
    origin = { x: 0, y: 0 },
    drag = false
  const reduce = () => matchMedia("(prefers-reduced-motion:reduce)").matches
  const events = new AbortController(),
    signal = events.signal
  const on = (target, event, listener) =>
    target.addEventListener(event, listener, { signal, passive: false })
  const project = () => data.projects.find((p) => id.startsWith(p.id + "/"))
  const theme = appearance(
    signal,
    (color, pref) => {
      preference = pref
      const app = $(".app")
      app.dataset.theme = color
      app.style.cssText = tokens(color, lines)
      const control = $('[data-act="theme"]')
      const label = color === "dark" ? "Light map" : "Dark map"
      control.setAttribute("aria-label", label)
      control.title = label
      control.innerHTML = icon(color === "dark" ? "sun" : "moon", 17) + "<span>" + label + "</span>"
      if ($(".preferences")) $(".preferences").innerHTML = preferences(pref)
      if (d) accent()
    },
    options.theme,
  )
  function accent() {
    $(".app").style.setProperty("--active", route(g.stops.get(id)?.line.color ?? "#192c4c"))
  }
  const networks = /* @__PURE__ */ new Map()
  function readingMap() {
    const key = layout === "tube" ? "tube" : "circle"
    if (!networks.has(key)) networks.set(key, network(lines, key))
    return networks.get(key)
  }
  function init() {
    networks.clear()
    dom.innerHTML = `<style>${css}</style><div class="app">${shell(g)}</div>`
    theme.refresh()
    on($("aside"), "scroll", () => {
      $("aside").classList.toggle("scrolled", $("aside").scrollTop > 96)
    })
  }
  function position() {
    return {
      id,
      layout,
      overview,
      relation,
      passage,
      outgoing: relation === "usedBy" ? outgoing : relation,
      levels,
      breadth,
      tab,
      opt,
      filter,
      tourIndex,
      stepIndex,
      trip,
      strip,
    }
  }
  function hash(push = false) {
    if (!options.syncHash) return
    const h = fragment(position())
    if (location.hash === h) return
    try {
      if (push && !playing) history.pushState(history.state, "", h)
      else history.replaceState(history.state, "", h)
    } catch {}
  }
  function restore(p) {
    ;({
      id,
      layout,
      overview,
      relation,
      passage,
      outgoing = "proof",
      levels,
      breadth,
      tab,
      opt,
      filter,
      tourIndex,
      stepIndex,
      trip,
      strip,
    } = p)
    planned = trip ? plan(g, trip) : void 0
    if (trip && planned && stepIndex > 0)
      passage = { mode: trip.mode, path: [planned.steps[stepIndex - 1].id, id] }
    if (overview && layout !== "tree") mapLayout = layout
    else proofLayout = layout
  }
  function deepLink() {
    if (!options.syncHash) return false
    const view = readFragment(g, location.hash)
    if (!view) return false
    restore(view)
    return true
  }
  function apply() {
    const svg = $(".diagram")
    if (!svg) return
    const stage = $(".stage")
    const box = { width: stage.clientWidth, height: stage.clientHeight }
    const view = viewport(d, box, { tx, ty, zoom })
    if (!view) return
    const { x, y, width, height, scale: scale2 } = view
    if (d.overview) svg.classList.toggle("compact", scale2 < 0.56)
    const amount = Math.round(zoom * 100) + "%"
    if ($(".controls output").textContent !== amount) $(".controls output").textContent = amount
    svg.setAttribute("viewBox", [x, y, width, height].join(" "))
    updateFinder(dom, d, view)
  }
  function fit() {
    ;({ zoom, tx, ty } = framed(d, $(".stage").getBoundingClientRect(), !!tour() && strip))
    apply()
  }
  function scale(by, x, y) {
    const box = $(".stage").getBoundingClientRect(),
      cx = x ?? box.width / 2,
      cy = y ?? box.height / 2
    const nominal = naturalScale(d, box)
    if (!nominal) return
    const next = Math.min(Math.max(12, 3 / nominal), Math.max(0.25, zoom * by))
    tx = cx - ((cx - tx) * next) / zoom
    ty = cy - ((cy - ty) * next) / zoom
    zoom = next
    apply()
  }
  function locate(point = d.stations.find((x) => x.id === id) ?? d.stations[0]) {
    const box = $(".stage").getBoundingClientRect()
    const s = naturalScale(d, box)
    if (!s) return
    ;({ zoom, tx, ty } = centre(d, box, Math.max(zoom, 1 / s), point))
    apply()
  }
  function header() {
    const guided = !!tour()
    $(".bar").innerHTML = modes(g, layout, overview, guided, strip, !!trip)
    const path2 = trail.length
      ? `<div class="path">${trail
          .slice(-3)
          .map(
            ({ where }, i) =>
              `<button data-back="${Math.max(0, trail.length - 3) + i}">${esc(g.label(where.id))}</button> › `,
          )
          .join("")}<b>${esc(g.label(id))}</b></div>`
      : ""
    $("nav").hidden = overview
    $("nav").innerHTML = overview ? "" : settings(relation, levels, breadth)
    $(".context").innerHTML = trip
      ? relations[trip.mode].help
      : !overview && trail.length
        ? button("back", "Return to previous node", icon("left", 15) + " Back") + path2
        : context2(g, id, d, filter, relation, guided)
    $(".foot").innerHTML = foot(d, playing, guided, zoom, !!g.stops.get(id)?.line.proof)
    $(".legend").innerHTML = guided
      ? tour()
          .steps.map(
            (s, i) =>
              `<button class="wayItem" aria-pressed="${i === stepIndex}" data-step="${i}">${i + 1}. ${esc(g.label(s.id))}</button>`,
          )
          .join("")
      : overview
        ? mapKey(g, filter)
        : dependencyKey(d)
    const selected = $(".legend [aria-pressed=true]")
    if (selected) {
      const key = $(".legend")
      if (key.scrollWidth > key.clientWidth)
        key.scrollLeft +=
          selected.getBoundingClientRect().left - key.getBoundingClientRect().left - 12
    }
  }
  function side() {
    accent()
    $("aside").innerHTML =
      '<div class="space mobile">' +
      button("sheet", "Resize details", icon("up", 16) + " Details", "tiny") +
      '<b class="sheetTitle">' +
      esc(g.label(id)) +
      "</b>" +
      (trail.length && !tour()
        ? button(
            "sheetBack",
            "Return to previous node",
            icon("left", 15) + " Back",
            "tiny sheetBack",
          )
        : "") +
      "</div>" +
      (tour() ? guideBox(tour(), stepIndex, !!trip, answers.get(tourIndex)) : "") +
      inspector(g, id, overview, tab, opt, !!tour(), relation, passage, outgoing)
    $("[data-act=sheet]").setAttribute(
      "aria-expanded",
      String($("main").classList.contains("full")),
    )
    $(".live").textContent = g.label(id) + " · " + project().title
  }
  function show(reset = true, anim = false, push = false) {
    const prev = d
    if (overview && !tour() && g.stops.has(id)) {
      mapStop = id
      mapFilter = filter
    }
    const t = tour()
    if (t && strip) {
      windowSize = routeWindow($(".stage").clientWidth, $(".stage").clientHeight)
      const sheet = itinerary(
        g,
        t,
        stepIndex,
        trip?.mode ?? "proof",
        windowSize.compact,
        windowSize.count,
      )
      offset = sheet.start
      d = sheet.d
      header()
      $(".layer").innerHTML = sheet.svg
      if (reset) fit()
      else apply()
      side()
      hash(push)
      return
    }
    offset = 0
    d = overview
      ? readingMap()
      : dependencies(g, id, layout, {
          relation,
          levels,
          breadth,
          limit: layout === "circle" ? 30 : 64,
        })
    header()
    $(".layer").innerHTML = drawing(
      d,
      g,
      id,
      filter,
      overview
        ? new Set((tour()?.steps ?? g.stops.get(id)?.line.stops ?? []).map((s) => s.id))
        : void 0,
    )
    if (tour()) {
      const { segments, markers } = journey(d, g, tour(), stepIndex)
      $(".diagram").classList.add("tourMap")
      $(".diagram .tracks").insertAdjacentHTML("afterend", segments)
      $(".diagram").insertAdjacentHTML("beforeend", markers)
      dom.querySelectorAll(".station").forEach((x) => {
        const i = tour().steps.findIndex((z) => z.id === x.dataset.id)
        if (i >= 0) {
          x.classList.add("onRoute")
          x.dataset.step = String(i)
        } else {
          x.setAttribute("tabindex", "-1")
        }
      })
    }
    if (reset) fit()
    else apply()
    side()
    if (anim && !reduce()) {
      const dots = Array.from(dom.querySelectorAll(".station"))
      for (const [i, el] of dots.entries()) {
        const a = d.stations[i],
          b = prev?.stations.find((n) => n.id === a.id)
        if (prev?.overview && overview && b) {
          el.animate(
            [
              { transform: `translate(${b.x}px,${b.y}px)` },
              { transform: `translate(${a.x}px,${a.y}px)` },
            ],
            { duration: 490, easing: "cubic-bezier(.22,.8,.2,1)" },
          )
        } else
          el.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 280,
            delay: Math.min(350, i * 16),
            fill: "backwards",
          })
      }
      dom.querySelectorAll(".rail").forEach((el) => {
        const len = el.getTotalLength()
        el.animate(
          [
            { strokeDasharray: len + " " + len, strokeDashoffset: len, opacity: 0 },
            { strokeDasharray: len + " " + len, strokeDashoffset: 0, opacity: 1 },
          ],
          { duration: 600, easing: "ease-out" },
        )
      })
    }
    hash(push)
  }
  function remember() {
    trail.push({
      where: position(),
      zoom,
      tx,
      ty,
      scroll: $("aside").scrollTop,
      opened: Array.from(dom.querySelectorAll("aside details"), (el) => el.open),
    })
    if (trail.length > 60) trail.shift()
  }
  function go(next, map = false, push = true, via, path2 = [id, next], inspectSource = false) {
    g.get(next)
    const same = overview && map && g.stops.has(next) && !tour()
    const changing = id !== next
    if (!map && push && changing) remember()
    if (!map && tour()) endWalk()
    if (map && !trip) trail = []
    passage = via && changing ? { mode: via, path: path2 } : void 0
    if (via && !map) {
      if (via === "usedBy" && relation !== "usedBy") outgoing = relation
      relation = via
    }
    id = next
    overview = map && (!!trip || g.stops.has(id))
    if (!overview) {
      filter = ""
      layout = proofLayout
    } else {
      layout = mapLayout
      relation = "proof"
      if (filter) filter = g.stops.get(id).line.code
    }
    if (trip && stepIndex > 0)
      passage = { mode: trip.mode, path: [planned.steps[stepIndex - 1].id, id] }
    if (changing) {
      tab = relation === "usedBy" ? "incoming" : "uses"
      opt = 0
    }
    if (inspectSource) tab = "lean"
    show(!same, !same && !tour(), push)
    $("aside").scrollTop = 0
    if (!reduce())
      $(".station.active")?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 320 })
    options.onSelect?.(id)
  }
  function visit(i) {
    const t = tour()
    if (!t?.steps[i]) return
    const from = stepIndex
    stepIndex = i
    filter = ""
    tab = "uses"
    go(t.steps[i].id, true)
    if (!reduce() && !playing && i === from + 1) {
      const path2 = dom.querySelectorAll(".journeyLink")[from - offset]
      if (path2) {
        const n = path2.getTotalLength()
        path2.animate(
          [
            { strokeDasharray: n + " " + n, strokeDashoffset: n },
            { strokeDasharray: n + " " + n, strokeDashoffset: 0 },
          ],
          { duration: 680, easing: "ease-out" },
        )
      }
    }
    if (!reduce())
      $('.waypoint[data-step="' + i + '"]')?.animate([{ opacity: 0.35 }, { opacity: 1 }], {
        duration: 700,
      })
  }
  function jump(n) {
    if (tour()) {
      visit(stepIndex + n)
      return
    }
    if (!overview) return
    const stop2 = g.stops.get(id)
    if (!stop2) return
    const a = stop2.line.stops,
      i = a.findIndex((x) => x.id === id)
    go(a[(i + n + a.length) % a.length].id, overview)
  }
  function stop() {
    session++
    playing = false
  }
  async function travel() {
    if (playing) {
      stop()
      header()
      return
    }
    const ticket = ++session
    const l = g.stops.get(id)?.line
    let steps = []
    if (tour()) {
      if (stepIndex === tour().steps.length - 1) visit(0)
      steps = tour()
        .steps.slice(stepIndex + 1)
        .map((s) => s.id)
    } else if (overview && l) {
      const i = l.stops.findIndex((s) => s.id === id)
      if (i === l.stops.length - 1) go(l.stops[0].id, true)
      steps = l.stops.slice(i === l.stops.length - 1 ? 1 : i + 1).map((s) => s.id)
    } else {
      let target = id
      const visited = /* @__PURE__ */ new Set([id])
      for (let i = 0; i < 8; i++) {
        const next = g
          .neighbors(target, relation)
          .slice(0, breadth)
          .filter((k) => !visited.has(k))
          .sort((a, b) => g.neighbors(b, relation).length - g.neighbors(a, relation).length)[0]
        if (!next) break
        visited.add(next)
        steps.push(next)
        target = next
      }
    }
    if (!steps.length) {
      tab = "lean"
      side()
      $(".tabs").scrollIntoView({ block: "nearest" })
      return
    }
    highlight(dom, d, g, null)
    playing = true
    header()
    for (const next of steps) {
      if (session !== ticket) return
      const active = $(".station.active")
      const targets = Array.from(dom.querySelectorAll(".station"))
      const end = targets.find(
        (x, i) => x.dataset.id === next && (overview || d.stations[i].parent === 0),
      )
      if (active && end && !reduce()) {
        const lineIdx = overview ? lines.findIndex((x) => x === l) : targets.indexOf(end) - 1
        const track = tour()
          ? dom.querySelectorAll(".journeyLink")[stepIndex - offset]
          : dom.querySelectorAll(".rail")[lineIdx]
        if (track) {
          let nearest2 = function (s) {
            let best = Infinity,
              result = 0
            for (let i = 0; i <= 300; i++) {
              const v = (len * i) / 300,
                p = track.getPointAtLength(v),
                dist = Math.hypot(p.x - s.x, p.y - s.y)
              if (dist < best) {
                best = dist
                result = v
              }
            }
            return result
          }
          var nearest = nearest2
          const train = document.createElementNS("http://www.w3.org/2000/svg", "circle")
          train.setAttribute("r", "8")
          train.setAttribute("class", "train")
          train.setAttribute("fill", "var(--accent)")
          train.setAttribute("stroke", "var(--paper)")
          train.setAttribute("stroke-width", "3")
          $(".diagram").append(train)
          const len = track.getTotalLength()
          const a = nearest2(d.stations[targets.indexOf(active)]),
            b = nearest2(d.stations[targets.indexOf(end)])
          const start = performance.now()
          await new Promise((resolve) => {
            function tick(now) {
              if (session !== ticket) {
                resolve()
                return
              }
              const t = Math.min(1, (now - start) / 920),
                p = track.getPointAtLength(a + (b - a) * (0.5 - 0.5 * Math.cos(t * Math.PI)))
              train.setAttribute("cx", String(p.x))
              train.setAttribute("cy", String(p.y))
              if (t < 1) requestAnimationFrame(tick)
              else resolve()
            }
            requestAnimationFrame(tick)
          })
          train.remove()
        }
      }
      if (session !== ticket) return
      if (tour()) visit(stepIndex + 1)
      else go(next, overview, true, overview ? void 0 : relation)
      await new Promise((r) => setTimeout(r, tour() ? 5800 : 3400))
    }
    if (session === ticket) {
      stop()
      header()
    }
  }
  function modal(content, wide = false) {
    if (!$(".dialog")) returnFocus = dom.activeElement
    $(".dialog")?.remove()
    $(".app").insertAdjacentHTML(
      "beforeend",
      `<div class="dialog"><section class="shell" role="dialog" aria-label="Proof Atlas" aria-modal="true" style="${wide ? "width:min(940px,100%)" : ""}"><div class="closer">${tool("close", "Close", "x")}</div>${content}</section></div>`,
    )
    $("header").inert = true
    $("main").inert = true
    const heading = $(".shell h2")
    if (heading) {
      heading.id = "dialog-title"
      $(".shell").setAttribute("aria-labelledby", "dialog-title")
    }
    $(".dialog button")?.focus()
  }
  function highlightMention(step) {
    const marks = Array.from(dom.querySelectorAll(".shell .fullSource mark"))
    if (!marks.length) return
    const before = marks.findIndex((x) => x.hasAttribute("aria-current"))
    const index = before === -1 ? 0 : (before + step + marks.length) % marks.length
    const mark = marks[index]
    marks[before]?.removeAttribute("aria-current")
    mark.setAttribute("aria-current", "true")
    $(".mentionHead [role=status]").textContent =
      (marks.length === 1 ? "" : index + 1 + " / " + marks.length + " · ") +
      "L" +
      mark.parentElement.dataset.no
    const box = $(".shell .fullSource")
    const area = box.getBoundingClientRect(),
      bounds = mark.getBoundingClientRect()
    box.scrollTop += bounds.top - area.top + (bounds.height - box.clientHeight) / 2
    if (bounds.left < area.left || bounds.right > area.right)
      box.scrollLeft += bounds.left - area.left - 28
  }
  function close(refocus = true) {
    if (!$(".dialog")) return
    if (searchState) {
      previousSearch = searchState()
      searchState = void 0
    }
    $(".dialog").remove()
    const saved = sourceReturn
    sourceReturn = void 0
    if (refocus && saved) {
      $(".app").append(saved.dialog)
      $(".shell").scrollTop = saved.scroll
      saved.button.focus({ preventScroll: true })
      return
    }
    $("header").inert = false
    $("main").inert = false
    if (refocus)
      (returnFocus?.isConnected ? returnFocus : $("[data-act=help]")).focus({ preventScroll: true })
    returnFocus = void 0
  }
  function search(filters) {
    modal(searchBox)
    searchState = bindSearch($(".shell"), g, filters ?? previousSearch)
  }
  function help() {
    modal(helpText(preference))
  }
  function save() {
    if (overview && !tour() && !filter) {
      download(
        new Blob([poster(g, layout === "tube" ? "tube" : "circle", theme.current())], {
          type: "image/svg+xml",
        }),
        "Proof-Atlas-" + layout + ".svg",
      )
      return
    }
    const t = tour()
    const sheet =
      t && strip ? itinerary(g, t, stepIndex, trip?.mode ?? "proof", false, t.steps.length) : void 0
    const { width, height } = sheet?.d ?? d
    const clone = sheet
      ? new DOMParser().parseFromString(sheet.svg, "image/svg+xml").documentElement
      : $(".diagram").cloneNode(true)
    clone.classList.remove("compact")
    clone.setAttribute("viewBox", "0 0 " + width + " " + height)
    clone.querySelectorAll(".shortLabel").forEach((label) => label.remove())
    clone.querySelectorAll(".quiet,.linked").forEach((el) => el.classList.remove("quiet", "linked"))
    clone.setAttribute("width", String(width))
    clone.setAttribute("height", String(height))
    const style = document.createElementNS("http://www.w3.org/2000/svg", "style")
    style.textContent = mapStyle
    clone.prepend(style)
    const title = document.createElementNS("http://www.w3.org/2000/svg", "title")
    title.textContent =
      (tour()?.title ?? (overview ? "Reading routes" : g.label(id) + " · " + relation)) +
      " · " +
      (data.title ?? project().title)
    clone.prepend(title)
    clone.setAttribute("style", tokens(theme.current(), lines))
    clone.querySelectorAll(".train").forEach((n) => n.remove())
    const background = document.createElementNS("http://www.w3.org/2000/svg", "rect")
    background.setAttribute("width", "100%")
    background.setAttribute("height", "100%")
    background.setAttribute("fill", "var(--paper)")
    clone.prepend(background)
    clone.style.width = width + "px"
    clone.style.height = height + "px"
    clone.style.background = "var(--paper)"
    download(
      new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }),
      "Proof-Atlas-" + layout + ".svg",
    )
  }
  function download(blob, filename) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2e3)
  }
  function home(resume = false) {
    endWalk()
    $("main").classList.remove("full")
    filter = resume ? mapFilter : ""
    trail = []
    if (!resume || tab === "incoming") tab = "uses"
    relation = "proof"
    const next =
      resume && mapStop && g.stops.has(mapStop) ? mapStop : g.stops.has(id) ? id : first()
    go(next, true, false)
    fit()
  }
  function back(i = trail.length - 1) {
    if (!trail[i]) return
    const old = trail[i]
    trail = trail.slice(0, i)
    restore(old.where)
    ;({ zoom, tx, ty } = old)
    show(false, false, true)
    dom.querySelectorAll("aside details").forEach((el, i2) => {
      if (old.opened[i2] != null) el.open = old.opened[i2]
    })
    $("aside").scrollTop = old.scroll
    options.onSelect?.(id)
  }
  function switchLayout(k) {
    stop()
    if (trip) {
      relation = trip.mode
      endWalk()
      proofLayout = k
      go(id)
      return
    }
    strip = false
    if (k === "tree" && overview) {
      proofLayout = k
      tourIndex = -1
      go(id)
      return
    }
    layout = k
    if (overview) mapLayout = k
    else proofLayout = k
    show(true, true)
  }
  init()
  deepLink()
  show(true, true)
  if (options.syncHash)
    on(window, "popstate", () => {
      if (!deepLink()) return
      close(false)
      stop()
      trail = []
      $("main").classList.remove("full")
      show()
      $("aside").scrollTop = 0
      options.onSelect?.(id)
    })
  function illuminate(el) {
    if (!d || tour() || playing || down || $(".dialog")) return
    highlight(dom, d, g, el, relation)
  }
  on(dom, "pointerover", (ev) => {
    if (ev.pointerType !== "touch") illuminate(ev.target)
  })
  on(dom, "pointerout", (ev) => {
    if (!ev.relatedTarget || !dom.contains(ev.relatedTarget)) illuminate(null)
  })
  on(dom, "focusin", (ev) => {
    const el = ev.target
    illuminate(el)
    if (el.matches(".station:focus-visible")) {
      const i = Array.from(dom.querySelectorAll(".station")).indexOf(el)
      const box = $(".stage").getBoundingClientRect(),
        r = el.getBoundingClientRect()
      if (
        d.stations[i] &&
        (r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom)
      ) {
        $(".stage").scrollTop = $(".stage").scrollLeft = 0
        locate(d.stations[i])
      }
    }
  })
  on(dom, "focusout", () => illuminate(null))
  on(dom, "click", (ev) => {
    const t = ev.target
    if (drag && t.closest(".stage")) {
      drag = false
      return
    }
    if (t.classList.contains("dialog")) {
      close()
      return
    }
    const el = t.closest("button,[data-id],[data-step]")
    if (!el) return
    const a = el.dataset,
      k = a.act
    if (k === "play") {
      void travel()
      return
    }
    if (playing) {
      stop()
      header()
    }
    if (a.owner && a.target) {
      const parent = el.closest(".dialog")
      if (parent) sourceReturn = { dialog: parent, button: el, scroll: $(".shell").scrollTop }
      modal(fullSource(g.get(a.owner), g.get(a.target)), true)
      highlightMention(0)
      return
    }
    if (a.themeChoice) {
      theme.set(a.themeChoice)
      $("[data-theme-choice=" + preference + "]").focus()
      return
    }
    if (a.project) {
      search({ project: a.project, module: a.module, kind: a.kind, audit: a.audit })
      return
    }
    if (a.walk) {
      const chosen = { from: id, to: a.walk, mode: a.mode }
      const path2 = plan(g, chosen)
      if (!path2) return
      close()
      endWalk()
      remember()
      trip = chosen
      planned = path2
      visit(0)
      return
    }
    if (a.pair) {
      modal(`<div data-pair-root="${esc(a.pair)}">${searchBox}</div>`)
      $(".shell h2").textContent = "Compare with " + g.label(a.pair)
      bindSearch($(".shell"), g, {}, a.pair)
      return
    }
    const left = el.closest("[data-pair-root]")?.dataset.pairRoot
    if (left && a.id) {
      const pair = data.comparisons?.find((c) => c.ids.includes(left) && c.ids.includes(a.id))
      modal(
        comparison(g, {
          title: pair?.title ?? "Compare declarations",
          text: pair?.text ?? "",
          ids: [left, a.id],
        }),
        true,
      )
      return
    }
    if (a.compareBy != null) {
      chooseAspect($(".shell"), a.compareBy)
      return
    }
    if (a.compare != null) {
      modal(comparison(g, data.comparisons[Number(a.compare)]), true)
      return
    }
    if (a.tour != null) {
      close()
      endWalk()
      stepIndex = 0
      relation = "proof"
      tourIndex = Number(a.tour)
      visit(0)
      fit()
      return
    }
    if (a.stop) {
      close(false)
      $("main").classList.remove("full")
      endWalk()
      filter = ""
      tab = "uses"
      go(a.stop, true)
      fit()
      $("h1").focus({ preventScroll: true })
      return
    }
    if (a.step != null) {
      visit(Number(a.step))
      return
    }
    if (a.id) {
      const fromMap = !!el.closest(".stage")
      const fromDialog = !!el.closest(".dialog")
      const previous = id
      const path2 =
        fromMap && !overview
          ? ancestry(d, Number(a.index)).map((i) => d.stations[i].id)
          : [id, a.id]
      const mode = fromMap && !overview ? relation : a.reference
      const next = a.id
      const inNetwork = fromMap && overview
      if (!inNetwork && fromMap && previous === next) return
      close(false)
      if (fromMap || fromDialog) $("main").classList.remove("full")
      go(next, inNetwork, true, mode, path2, a.clause != null)
      if (ev.detail === 0 || fromDialog) {
        const selected = fromMap ? $(".station.active") : $("h1")
        selected?.focus({ preventScroll: true })
      }
      return
    }
    if (a.back) {
      back(Number(a.back))
      return
    }
    if (a.layout) {
      switchLayout(a.layout)
      return
    }
    if (a.line) {
      filter = filter === a.line ? "" : a.line
      const line = lines.find((x) => x.code === a.line)
      if (filter && g.stops.get(id)?.line !== line) go(line.stops[0].id, true)
      else show(false)
      return
    }
    if (a.answer != null && tour()?.checkpoint) {
      const chosen = Number(a.answer)
      answers.set(tourIndex, chosen)
      $(".quiz").outerHTML = quiz(tour(), chosen)
      $('[data-answer="' + chosen + '"]').focus({ preventScroll: true })
      $(".feedback").scrollIntoView({ block: "nearest" })
      $(".live").textContent = $(".feedback").textContent
      return
    }
    if (a.choice != null) {
      opt = Number(a.choice)
      side()
      $('[data-choice="' + opt + '"]').focus({ preventScroll: true })
      $(".live").textContent = $(".outcome").textContent
      hash()
      return
    }
    if (a.tab) {
      tab = a.tab
      if (!overview && tab === "incoming" && relation !== "usedBy") {
        outgoing = relation
        relation = "usedBy"
        show()
      } else if (!overview && tab === "uses" && relation === "usedBy") {
        relation = outgoing
        show()
      } else side()
      hash()
      const control = $('[data-tab="' + tab + '"]')
      control.focus({ preventScroll: true })
      const aside = $("aside")
      if ($("main").classList.contains("full") || $(".mobile").offsetHeight === 0) {
        if ($(".tabs").offsetTop + 155 > aside.scrollTop + aside.clientHeight)
          aside.scrollTop = $(".tabs").offsetTop - $(".mobile").offsetHeight
      } else aside.scrollTop = $(".tabs").offsetTop - $(".mobile").offsetHeight
      return
    }
    switch (k) {
      case "stops":
        modal(directory(g, id))
        bindDirectory($(".shell"))
        break
      case "network":
        if (!overview) home(true)
        break
      case "locate":
        locate()
        break
      case "theme":
        theme.toggle()
        break
      case "scope":
        modal(scope(g))
        break
      case "evidence": {
        const mode = overview && tab === "incoming" ? "usedBy" : relation
        modal(evidence(g, id, mode), true)
        bindEvidence(
          $(".shell"),
          g,
          id,
          mode,
          overview ? void 0 : new Set(d.stations.map((s) => s.id)),
        )
        break
      }
      case "clearLine":
        filter = ""
        show(false)
        break
      case "strip":
        strip = true
        show()
        break
      case "tours":
        modal(catalogue(g))
        break
      case "route":
        modal("")
        planner($(".shell"), g, id, overview ? "proof" : relation)
        break
      case "exitTour":
        if (trip) {
          const { from, mode } = trip
          endWalk()
          if (trail.at(-1)?.where.id === from) back()
          else {
            relation = mode
            tab = mode === "usedBy" ? "incoming" : "uses"
            go(from, false, false)
          }
        } else {
          endWalk()
          go(id, true)
          fit()
        }
        break
      case "tourNext":
        visit(stepIndex + 1)
        break
      case "tourPrev":
        visit(stepIndex - 1)
        break
      case "finishTour":
        id = trip ? id : tour().steps[0].id
        relation = trip?.mode ?? "proof"
        endWalk()
        proofLayout = "tree"
        tab = relation === "usedBy" ? "incoming" : "uses"
        opt = 0
        trail = []
        go(id, false)
        break
      case "prev":
        jump(-1)
        break
      case "next":
        jump(1)
        break
      case "sheet":
        el.setAttribute("aria-expanded", String($("main").classList.toggle("full")))
        $("aside").scrollTop = 0
        break
      case "trace":
        if (!overview) break
        if (tab === "incoming") {
          outgoing = "proof"
          relation = "usedBy"
        }
        tourIndex = -1
        $("main").classList.remove("full")
        go(id, false)
        break
      case "home":
        home()
        break
      case "sheetBack":
      case "back":
        back()
        if (k === "sheetBack")
          ($(".mobile .sheetBack") ?? $("[data-act=sheet]")).focus({ preventScroll: true })
        break
      case "search":
        search()
        break
      case "close":
        close()
        break
      case "help":
        help()
        break
      case "readExample": {
        const ex = g.stops.get(id)?.stop.exercise
        if (ex?.source) modal(recordedExample(ex, opt), true)
        break
      }
      case "example":
        $("[data-tab=uses]").click()
        $('[data-choice="' + opt + '"]').focus({ preventScroll: true })
        $(".illustration").scrollIntoView({ block: "nearest" })
        break
      case "connection":
        if ($(".mobile").offsetHeight > 0) $("main").classList.add("full")
        $("[data-tab=claim]").click()
        $(".clause")?.setAttribute("open", "")
        $(".application")?.scrollIntoView({ block: "nearest" })
        break
      case "readClaim":
        modal(
          "<h2>" + esc(g.label(id)) + "</h2>" + statement(g.get(id), true, g.reading(id), g),
          true,
        )
        break
      case "nextMention":
      case "priorMention":
        highlightMention(k === "nextMention" ? 1 : -1)
        break
      case "expand":
        modal(fullSource(g.get(id)), true)
        break
      case "minus":
        scale(0.8)
        break
      case "plus":
        scale(1.25)
        break
      case "fit":
        zoom = 1
        tx = ty = 0
        apply()
        break
      case "json":
        download(new Blob([JSON.stringify(data)], { type: "application/json" }), "Proof-Atlas.json")
        break
      case "load":
        $(".shell input[type=file]").click()
        break
      case "save":
        save()
        break
    }
  })
  on(dom, "change", async (ev) => {
    const t = ev.target
    if (t.type === "file" && t.files?.length) {
      try {
        const next = new Graph(JSON.parse(await t.files[0].text()))
        stop()
        data = next.data
        g = next
        lines = data.lines
        id = first()
        endWalk()
        proofLayout = "tree"
        mapLayout = "circle"
        mapStop = void 0
        mapFilter = ""
        passage = void 0
        outgoing = "proof"
        opt = 0
        tab = "uses"
        levels = 2
        breadth = 6
        answers.clear()
        previousSearch = void 0
        searchState = void 0
        returnFocus = void 0
        sourceReturn = void 0
        observer.disconnect()
        init()
        observer.observe($(".stage"))
        home()
      } catch (err) {
        modal("<h2>Could not open atlas</h2><p>" + esc(String(err)) + "</p>")
      }
      return
    }
    if (t.dataset.select === "relation") {
      if (relation !== "usedBy") outgoing = relation
      relation = t.value
      tab = relation === "usedBy" ? "incoming" : "uses"
    } else if (t.dataset.select === "levels") levels = Number(t.value)
    else if (t.dataset.select === "breadth") breadth = Number(t.value)
    else return
    stop()
    show(true, true)
    $('[data-select="' + t.dataset.select + '"]').focus({ preventScroll: true })
  })
  function keyboard(ev) {
    if (ev.key === "Escape") {
      if ($(".dialog")) close()
      else if (playing) {
        stop()
        header()
      } else if ($("main").classList.contains("full")) $("[data-act=sheet]").click()
      else if (filter) {
        filter = ""
        show(false)
      } else if (tour()) $("[data-act=exitTour]").click()
      else if (trail.length) back()
      else if (!overview && lines.length) home(true)
      return
    }
    if ($(".dialog") && ev.key === "Tab") {
      const buttons = Array.from(
        dom.querySelectorAll(
          '.shell :is(button:not([disabled]),a[href],input,select,summary,[tabindex="0"])',
        ),
      ).filter((x) => x.getClientRects().length > 0)
      const next = ev.shiftKey ? buttons.at(-1) : buttons[0]
      if (
        next &&
        (dom.activeElement === (ev.shiftKey ? buttons[0] : buttons.at(-1)) || !dom.activeElement)
      ) {
        ev.preventDefault()
        next.focus()
      }
      return
    }
    if (
      $(".dialog") ||
      ev.altKey ||
      ev.ctrlKey ||
      ev.metaKey ||
      dom.activeElement?.matches("select,input")
    )
      return
    if (ev.key === "/") {
      ev.preventDefault()
      stop()
      header()
      search()
      return
    }
    if (ev.key === "+" || ev.key === "=") scale(1.25)
    if (ev.key === "-") scale(0.8)
    if (ev.key === "0") {
      zoom = 1
      tx = 0
      ty = 0
      apply()
    }
    if (ev.key === "Enter" || ev.key === " ") {
      const el = dom.activeElement
      if (el?.matches(".station,.waypoint")) {
        ev.preventDefault()
        el.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      }
    }
    if (ev.key.startsWith("Arrow")) {
      if (
        dom.activeElement !== $(".stage") &&
        (ev.key === "ArrowUp" || ev.key === "ArrowDown" || !overview)
      )
        return
      ev.preventDefault()
      if (dom.activeElement === $(".stage")) {
        tx += ev.key === "ArrowLeft" ? 40 : ev.key === "ArrowRight" ? -40 : 0
        ty += ev.key === "ArrowUp" ? 40 : ev.key === "ArrowDown" ? -40 : 0
        apply()
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        stop()
        jump(ev.key === "ArrowLeft" ? -1 : 1)
      }
    }
  }
  on(options.syncHash ? window : dom, "keydown", keyboard)
  const points = /* @__PURE__ */ new Map()
  let last = 0
  on(dom, "wheel", (ev) => {
    if (!ev.target.closest(".stage")) return
    ev.preventDefault()
    const r = $(".stage").getBoundingClientRect()
    scale(
      Math.exp(-Math.max(-100, Math.min(100, ev.deltaY)) * 3e-3),
      ev.clientX - r.left,
      ev.clientY - r.top,
    )
  })
  on(dom, "pointerdown", (ev) => {
    if (!ev.target.closest(".stage")) return
    if (!tour()) highlight(dom, d, g, null)
    points.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    last = 0
    down = true
    drag = false
    origin = { x: ev.clientX - tx, y: ev.clientY - ty }
  })
  on(window, "pointermove", (ev) => {
    if (!down || !points.has(ev.pointerId)) return
    points.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
    if (points.size === 2) {
      const [a, b] = [...points.values()],
        dist = Math.hypot(a.x - b.x, a.y - b.y),
        r = $(".stage").getBoundingClientRect()
      if (last) scale(dist / last, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top)
      last = dist
      drag = true
      return
    }
    const x = ev.clientX - origin.x,
      y = ev.clientY - origin.y
    if (!drag && Math.hypot(x - tx, y - ty) < 5) return
    drag = true
    $(".stage").classList.add("drag")
    tx = x
    ty = y
    apply()
  })
  function release(ev) {
    if (!points.delete(ev.pointerId)) return
    if (points.size) {
      const a = [...points.values()][0]
      origin = { x: a.x - tx, y: a.y - ty }
      return
    }
    down = false
    $(".stage").classList.remove("drag")
  }
  on(window, "pointerup", release)
  on(window, "pointercancel", release)
  const observer = new ResizeObserver(() => {
    const size = routeWindow($(".stage").clientWidth, $(".stage").clientHeight)
    if (tour() && strip && (size.compact !== windowSize.compact || size.count !== windowSize.count))
      show()
    else fit()
  })
  observer.observe($(".stage"))
  return {
    select: (k) => {
      stop()
      endWalk()
      go(k)
    },
    layout: switchLayout,
    get selected() {
      return id
    },
    destroy() {
      stop()
      observer.disconnect()
      events.abort()
      dom.replaceChildren()
    },
  }
}
export { dependencies, mount, network, poster }
