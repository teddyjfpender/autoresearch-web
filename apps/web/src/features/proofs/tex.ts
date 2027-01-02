import katex from "katex"

/** Short names for what the formulas use often, as they stand in proof-maths.json. */
export type Macros = Readonly<Record<string, string>>

/**
 * Keeps a type on the line of its value and lets a line end after a comma instead. A prime is kept clear
 * of a tall slanted letter before it.
 */
const spaced = (tex: string) =>
  tex
    .replaceAll(/\\in(?![A-Za-z])/g, "\\in\\nobreak ")
    .replaceAll(/,\\(?:;|quad(?![A-Za-z]))(?!\s*\\allowbreak)/g, "$&\\allowbreak ")
    .replaceAll(/\\var\{(\w*[bdfhklt])\}(?=')/g, "{\\var{$1}\\mkern2mu}")

/** Draws a formula ahead of time. What it gives is hidden from a screen reader, which gets `sayTex`. */
export const drawTex = (tex: string, macros: Macros) =>
  katex.renderToString(spaced(tex), {
    // KaTeX writes to the object that it is given.
    macros: { ...macros },
    output: "html",
    throwOnError: true,
    strict: "error",
    trust: false,
  })

/** How each sign is said. An empty text is a sign for the eye only. */
const SAID: Readonly<Record<string, string>> = {
  none: "no value",
  true: "true",
  false: "false",
  Felt: "the felts",
  Nat: "the natural numbers",
  Int: "the integers",
  varphi: "phi",
  psi: "psi",
  sigma: "sigma",
  top: "top",
  varnothing: "the empty state",
  ldots: "and so on",
  in: "in",
  notin: "not in",
  subseteq: "a part of",
  forall: "for every",
  exists: "there is",
  lnot: "not",
  land: ", and",
  lor: ", or",
  implies: ", implies",
  iff: ", if and only if",
  le: "is at most",
  ne: "is not equal to",
  to: "to",
  times: "times",
  cdot: "times",
  bmod: "modulo",
  sqsubseteq: "is extended by",
  models: "make true",
  sim: "is related to",
  approx: "is alike to",
  vdash: ": the run from",
  Downarrow: "returns",
  rightsquigarrow: "can reach",
  mapsto: "set to",
  mid: "for",
  quad: ",",
  lfloor: "the whole part of",
  rfloor: ",",
  ";": "",
  ",": "",
  "!": "",
  allowbreak: "",
  bigl: "",
  bigr: "",
  left: "",
  right: "",
}
const SIGNS: Readonly<Record<string, string>> = {
  "=": "equals",
  "<": "is less than",
  "+": "plus",
  "-": "minus",
  "/": "divided by",
  ".": "dot",
  ",": ",",
}
/** The macros that take something, by how many things they take. */
const TAKES: Readonly<Record<string, number>> = {
  fn: 1,
  type: 1,
  var: 1,
  text: 1,
  mathbin: 1,
  opt: 1,
  listof: 1,
  ok: 1,
  err: 1,
  len: 1,
  evalc: 2,
  evalx: 2,
  after: 4,
  runs: 1,
}
/** Signs that make a statement of what stands around them. */
const STATES = new Set(["\\forall", "\\exists", "\\land", "\\implies", "\\vdash", "\\runs", "="])
const CLOSES: Readonly<Record<string, string>> = { "(": ")", "[": "]", "\\{": "\\}" }

const argument = (given: readonly string[], index: number) => given[index] ?? ""

/** Says a macro, with what it was given already in words. */
function withArguments(name: string, given: readonly string[]) {
  const [a, b, c, d] = [0, 1, 2, 3].map((index) => argument(given, index))
  switch (name) {
    case "opt":
      return `${a} or no value`
    case "listof":
      return `the lists of ${a}`
    case "ok":
      return `success with ${a}`
    case "err":
      return `the error ${a}`
    case "len":
      return `the length of ${a}`
    case "evalc":
      return `the value of ${a} in ${b}`
    case "evalx":
      return `the value of ${a} under ${b}`
    case "after":
      return `${a} without ${b} and with ${c} set to ${d}`
    case "runs":
      return `by branch ${a} gives`
    case "mathbin":
      return "followed by"
    default:
      return a ?? ""
  }
}

/** Joins words, with no space before a comma and no comma twice. */
const joined = (words: readonly string[]) =>
  words
    .join(" ")
    .replaceAll(/\s+/g, " ")
    .replaceAll(/ ?([,:])(?: ?[,:])*/g, "$1")
    .replaceAll(/^[\s,]+|[\s,]+$/g, "")

/**
 * Says a formula in words, for a screen reader. It knows the signs that the formulas of this site
 * use, and refuses any other, so that none is left out without a word.
 */
export function sayTex(tex: string): string {
  const pieces = tex.match(/\\[a-zA-Z]+|\\.|\d+|'+|::|\S|\s+/g) ?? []
  let at = 0
  const isSpace = () => /^\s+$/.test(pieces[at] ?? "")
  const skip = () => {
    while (/^(?:\s+|\\[;,!]|\\(?:bigl|bigr|left|right|allowbreak))$/.test(pieces[at] ?? "")) at += 1
  }
  /** What stands between braces, as it was written. */
  const raw = () => {
    while (isSpace()) at += 1
    if (pieces[at] !== "{") return pieces[at++] ?? ""
    const from = ++at
    for (let depth = 1; depth > 0; at += 1) {
      if (pieces[at] === undefined) throw new Error(`A brace is open in ${tex}`)
      if (pieces[at] === "{") depth += 1
      if (pieces[at] === "}") depth -= 1
    }
    return pieces.slice(from, at - 1).join("")
  }
  const group = () => sayTex(raw())
  /** Goes on to the sign that closes a bracket, and gives its parts between commas. */
  const bracket = (close: string) => {
    const parts: string[][] = [[]]
    let isName = false
    skip()
    while (pieces[at] !== close) {
      if (pieces[at] === undefined) throw new Error(`A bracket is open in ${tex}`)
      if (pieces[at] === ",") {
        at += 1
        parts.push([])
        isName = false
      } else isName = next(parts.at(-1) ?? [], isName)
      skip()
    }
    at += 1
    return parts.map(joined).filter((part) => part !== "")
  }
  /** Says the next piece. It tells whether that was a name, which the brackets after it belong to. */
  const next = (out: string[], isAfterName: boolean): boolean => {
    const piece = pieces[at++] ?? ""
    const say = (isName: boolean, ...words: string[]) => {
      out.push(...words)
      return isName
    }
    if (/^\s+$/.test(piece)) return isAfterName
    if (/^[a-zA-Z]$/.test(piece)) return say(true, piece)
    if (/^\d+$/.test(piece)) return say(false, piece)
    if (piece.startsWith("'")) {
      out.push(["", "prime", "double prime"][piece.length] ?? "prime")
      return true
    }
    if (piece === "{") {
      at -= 1
      out.push(group())
      return true
    }
    if (piece === "_") return say(true, "sub", group())
    if (piece === "^") {
      const power = raw()
      const isNumber = /\d$/.test(out.at(-1) ?? "")
      // On a sign, it says more about how the two sides belong together.
      const isCost = out.at(-1) === SAID["Downarrow"]
      out.push(isNumber ? "to the power" : isCost ? ", at the cost" : "with", sayTex(power))
      if (!isNumber) out.push(",")
      return true
    }
    if (piece === "::") return say(false, "followed by")
    if (piece === ":") {
      out.push(pieces.slice(at).join("").includes("\\runs") ? "on" : "from")
      return false
    }
    if (Object.hasOwn(CLOSES, piece)) {
      const from = at
      const parts = bracket(CLOSES[piece] ?? "")
      // A comma in a statement does not make a pair of what stands on either side.
      const isStatement = pieces.slice(from, at).some((sign) => STATES.has(sign))
      const inside = parts.join(", ")
      const isState = inside.includes(" set to ") && piece === "["
      if (piece === "\\{") out.push("the set of", inside, ",")
      else if (isState)
        out.push(out.at(-1) === "the empty state" ? "" : "the state", "with", inside)
      else if (isAfterName) out.push(piece === "(" ? "of" : "at", inside, ",")
      else if (piece === "[") out.push(inside === "" ? "the empty list" : `the list ${inside},`)
      else if (parts.length > 1 && !isStatement) out.push(inside, ",")
      else if (/^the lists of \S+$/.test(inside)) out.push(inside)
      else out.push("open bracket", inside, "close bracket")
      return true
    }
    if (Object.hasOwn(SIGNS, piece)) return say(false, SIGNS[piece] ?? "")
    if (!piece.startsWith("\\")) throw new Error(`No words for ${piece} in ${tex}`)
    const name = piece.slice(1)
    if (name === "langle") return say(true, bracket("\\rangle").join(", "), ",")
    if (name === "begin") {
      raw()
      const end = pieces.findIndex((one, index) => index >= at && one === "\\end")
      const cases = pieces.slice(at, end).join("").split("\\\\")
      at = end + 1
      raw()
      out.push(cases.map((one) => one.split("&").map(sayTex).join(" ")).join("; "))
      return true
    }
    if (Object.hasOwn(TAKES, name)) {
      const given = Array.from({ length: TAKES[name] ?? 0 }, () =>
        ["text", "fn", "type", "var"].includes(name) ? raw() : name === "mathbin" ? raw() : group(),
      )
      out.push(withArguments(name, given))
      return !["text", "runs", "mathbin"].includes(name)
    }
    const words = SAID[name]
    if (words === undefined) throw new Error(`No words for ${piece} in ${tex}`)
    out.push(words)
    return words === "" ? isAfterName : ["varphi", "psi", "sigma", "varnothing"].includes(name)
  }
  const out: string[] = []
  let isName = false
  while (at < pieces.length) isName = next(out, isName)
  return joined(out)
}
