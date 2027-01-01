/** What the words and signs of a Lean proof do, for a reader who has never met them. */
const WORDS: Readonly<Record<string, string>> = {
  theorem: "Starts a statement that Lean has checked. Its name comes next.",
  by: "Starts a proof written in steps. Each step changes what is left to prove.",
  intro: "Takes what the goal speaks about and gives it a name.",
  rintro: "Takes what the goal gives and splits it into its parts at once.",
  obtain: "Takes a fact apart and names the pieces.",
  rcases: "Takes a fact or a value apart, with one case for each form it can have.",
  cases: "Makes one case for each form that a value or a fact can have.",
  induction: "Proves it for the smallest case, then shows that one more step does not break it.",
  generalizing: "Lets these values change from one step of the induction to the next.",
  ih: "The induction hypothesis: the claim, already known for the smaller case.",
  exact: "Gives the very thing that is asked for. This goal is done.",
  refine: "Gives most of the answer. Each ?_ is a part still to prove.",
  apply: "Uses a fact whose conclusion is the goal. Its conditions are then left to prove.",
  constructor: "Splits the goal into the parts it is made of.",
  left: "The goal is an “or”. This proves its first side.",
  right: "The goal is an “or”. This proves its second side.",
  have: "Proves a smaller fact first and keeps it for later.",
  show: "Says the goal again in other words that mean the same.",
  this: "The fact that was proved just before and given no name.",
  simp: "Simplifies, using facts that Lean knows and any listed here.",
  simpa: "Simplifies both sides, then closes the goal with the fact given.",
  simp_all: "Simplifies the goal and every fact, until nothing changes.",
  only: "Uses just the facts in the list.",
  rw: "Replaces one side of an equation with the other.",
  subst: "Two names stand for the same value, so keep only one.",
  unfold: "Opens a definition, so that we see what it says.",
  split: "Makes one case for each branch of an “if” or a “match”.",
  by_cases: "Makes two cases: it is true, or it is false.",
  rename_i: "Gives names to things that Lean named by itself.",
  omega: "Settles facts about whole numbers: sums, order and equality.",
  contradiction: "Two facts clash, so this case cannot happen.",
  rfl: "Both sides are the same by definition.",
  at: "Works on the facts named next, and not on the goal.",
  using: "Names the fact to use.",
  fun: "A function: for any input, give the following.",
  match: "Looks at the form of a value, with one answer for each form.",
  decide: "Lets Lean work out the answer by running the test.",
  def: "Starts a definition. Its name comes next.",
  structure: "Starts a definition made of named parts.",
  inductive: "Starts a definition that lists every form the thing can have.",
  Prop: "A statement, which is either true or false.",
  Nat: "A whole number from 0 up.",
  ℕ: "A whole number from 0 up.",
  Int: "A whole number, which can be below zero.",
}
const SIGNS: Readonly<Record<string, string>> = {
  "∀": "For every.",
  "∃": "There is.",
  "∧": "And. Both are true.",
  "∨": "Or. At least one is true.",
  "¬": "Not.",
  "→": "If the left is true, then so is the right. Between types, a function.",
  "↔": "If and only if. Both are true, or neither is.",
  "∈": "Is one of.",
  "≤": "Is at most.",
  "≠": "Is not equal to.",
  "×": "A pair, with one of each.",
  "⟨": "Opens a bundle of facts or values.",
  "⟩": "Closes a bundle of facts or values.",
  "▸": "Rewrites the fact after it with the equation before it.",
  "←": "Uses the equation from right to left.",
  "·": "Starts one case. Its steps are set in below.",
  "<;>": "Does the next step in every case that the last one left.",
  ":=": "Before it, the statement or the name. After it, the proof or the meaning.",
  "?_": "A part left for later.",
}
/** The same word or sign where it means something else. */
const ELSEWHERE: Readonly<Record<string, string>> = {
  "· input": "Stands for the input of a small function.",
  "rfl pattern": "Uses an equation at once: one side takes the place of the other everywhere.",
  "at *": "Works on every fact and on the goal.",
  "at ⊢": "Works on the facts named next, and on the goal.",
  "← bind":
    "Takes the value out of the result at the right. With no value there, the answer is none.",
}
const KEYWORDS = new Set(
  "theorem def structure inductive where fun match with if then else let by do deriving".split(" "),
)
/** Explained, but they look like any other name. */
const PLAIN = new Set(["Prop", "Nat", "ℕ", "Int", "this", "ih", "rfl"])

/** What a word means, by the key that `readLean` gives it. */
export const meaningOf = (key: string): string | undefined => {
  const list = [WORDS, SIGNS, ELSEWHERE].find((known) => Object.hasOwn(known, key))
  return list?.[key]
}

/** The key for the meaning of a word here, which the code around it can change. */
function keyOf(text: string, before: string, after: string, isPattern: boolean) {
  if (text === "·" && /[^\s·]/.test(before)) return "· input"
  if (text === "rfl" && isPattern) return "rfl pattern"
  if (text === "at" && /^\s*\*/.test(after)) return "at *"
  if (text === "at" && /^[^;<)]*⊢/.test(after)) return "at ⊢"
  if (text === "←" && /\blet\b[^:]*$/.test(before)) return "← bind"
  // A fact can have this name as well.
  const isName = text === "only" && !/\b(?:simp|simpa|simp_all|dsimp)\s+$/.test(before)
  return isName ? "" : text
}

/** Follows the patterns that take a fact apart: after rintro, before := with obtain, after with. */
function patterns() {
  let opener = ""
  let depth = 0
  return {
    isOpen: () => opener === "in",
    pass(text: string) {
      if (text === "rintro" || text === "obtain") opener = "in"
      else if (text === "rcases") opener = "rcases"
      else if (text === "with" && opener === "rcases") opener = "in"
      else if ([":=", "<;>", "=>"].includes(text)) opener = ""
      else if (text === "⟨") depth += 1
      else if (text === "⟩") depth = Math.max(0, depth - 1)
    },
    endLine() {
      if (depth === 0) opener = ""
    },
  }
}

/** A name in the source that the atlas knows: its line from 0, where it starts and ends, and whose it is. */
export type Link = readonly [line: number, start: number, end: number, id: string]

export interface Token {
  /** Where it starts in its line. */
  at: number
  text: string
  kind?: "comment" | "word" | "plain" | "sign" | "link"
  /** The key of its meaning, where it has one. */
  word?: string
  /** The declaration that a link names. */
  id?: string
}

const PIECE =
  /--.*|<;>|:=|\?_|[∀∃∧∨¬→↔∈≤≠×⟨⟩▸←·]|[\p{L}_][\p{L}\p{N}_'!?]*(?:\.[\p{L}\p{N}_][\p{L}\p{N}_'!?]*)*/gu

/** Cuts Lean source into lines, and each line into the pieces that are shown in a way of their own. */
export function readLean(source: string, links: readonly Link[]): Token[][] {
  let inComment = false
  const pattern = patterns()
  return source.split("\n").map((line, row) => {
    if (inComment || line.trimStart().startsWith("/-")) {
      inComment = !line.includes("-/")
      return [{ at: 0, text: line, kind: "comment" }]
    }
    const tokens: Token[] = []
    const plain = (from: number, to: number) => {
      let at = from
      for (const piece of line.slice(from, to).matchAll(PIECE)) {
        const [text] = piece
        const start = from + piece.index
        const key = keyOf(
          text,
          line.slice(0, start),
          line.slice(start + text.length),
          pattern.isOpen(),
        )
        pattern.pass(text)
        const isExplained = meaningOf(key) !== undefined
        const isWord = isExplained || KEYWORDS.has(text)
        const kind = text.startsWith("--")
          ? "comment"
          : Object.hasOwn(SIGNS, text)
            ? "sign"
            : isWord && line[start - 1] !== "."
              ? PLAIN.has(text)
                ? "plain"
                : "word"
              : undefined
        if (kind === undefined) continue
        if (start > at) tokens.push({ at, text: line.slice(at, start) })
        tokens.push({ at: start, text, kind, ...(isExplained ? { word: key } : {}) })
        at = start + text.length
      }
      if (to > at) tokens.push({ at, text: line.slice(at, to) })
    }
    let at = 0
    for (const [, start, end, id] of links
      .filter(([on]) => on === row)
      .toSorted((a, b) => a[1] - b[1])) {
      if (start < at) continue
      plain(at, start)
      tokens.push({ at: start, text: line.slice(start, end), kind: "link", id })
      at = end
    }
    plain(at, line.length)
    pattern.endLine()
    return tokens
  })
}

/** How many lines the statement takes: up to the one where its proof starts. */
export function statementEnd(source: string) {
  const lines = source.split("\n")
  const end = lines.findIndex(
    (line) => /:=\s*(?:by|rfl|fun\b.*)?\s*(?:simp.*)?$/.test(line) || /^\s+\| /.test(line),
  )
  if (end === -1) return lines.length
  return /^\s+\| /.test(lines[end] ?? "") ? end : end + 1
}

const IDENTIFIER = /[\p{L}_][\p{L}\p{N}_'!?]*(?:\.[\p{L}\p{N}_][\p{L}\p{N}_'!?]*)*/gu

/**
 * Finds the names a text uses among the declarations it is known to use, and shortens each full name
 * to what would be written from inside `home`. Lean prints full names, which are hard to read.
 */
export function linkNames(
  text: string,
  known: readonly { id: string; name: string }[],
  home: string,
  /** True for source, where names are already short. Then the end of a name is enough to know it by. */
  isShort = false,
): { text: string; links: Link[] } {
  const byName = new Map(known.map((item) => [item.name, item.id]))
  const places = home.split(".")
  const spaces = places.map((_, index) => `${places.slice(0, index + 1).join(".")}.`).toReversed()
  const shorten = (name: string) => {
    const space = spaces.find((prefix) => name.startsWith(prefix))
    return space === undefined ? name : name.slice(space.length)
  }
  const links: Link[] = []
  const lines = text.split("\n").map((line, row) => {
    let out = ""
    let at = 0
    for (const match of line.matchAll(IDENTIFIER)) {
      out += line.slice(at, match.index)
      const [word] = match
      at = match.index + word.length
      const id = byName.get(word)
      const short = shorten(word)
      if (id !== undefined) links.push([row, out.length, out.length + short.length, id])
      else {
        // A name after a dot belongs to the type of what stands before it.
        const last = word.split(".").at(-1) ?? word
        const whole = known.filter(({ name }) => isShort && name.endsWith(`.${word}`))
        const same =
          whole.length > 0 || !word.includes(".")
            ? whole
            : known.filter(({ name }) => name.endsWith(`.${last}`))
        const [only] = same
        if (only !== undefined && same.length === 1) {
          const length = whole.length > 0 ? short.length : last.length
          links.push([row, out.length + short.length - length, out.length + short.length, only.id])
        }
      }
      out += short
    }
    return out + line.slice(at)
  })
  return { text: lines.join("\n"), links }
}
