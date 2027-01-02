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
const list = (words: string) => new Set(words.split(" "))
const KEYWORDS = list(
  "theorem def abbrev structure inductive where fun match with if then else let by do deriving private protected instance",
)
/** Words that change what is left to prove. */
const TACTICS = list(
  "intro rintro obtain rcases cases induction exact refine apply constructor left right have show suffices from simp simpa simp_all dsimp rw rwa subst unfold split by_cases rename_i revert generalize generalizing change congr funext case all_goals omega decide contradiction at using only",
)
/** Of these, the ones that Lean also uses as names, so they count only at the start of a step. */
const AT_START = list("from change case congr funext generalize revert")
/** The names after one of these are new: they are what it defines. */
const DEFINES = list("theorem def abbrev structure inductive")
const TYPES = list("Nat ℕ Int ℤ Bool Prop Type List Option Array String Fin")
/** What a value can be made with. Lean also writes the others with a dot before them. */
const CTORS = list("some none true false ok error rfl nil cons")
/** These are names that the proof gives by itself. */
const GIVEN = list("this ih")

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

/** What a piece of Lean is, which gives it its colour. */
export type Kind =
  "comment" | "keyword" | "tactic" | "type" | "def" | "ctor" | "number" | "bound" | "sign"

export interface Token {
  /** Where it starts in its line. */
  at: number
  text: string
  kind?: Kind
  /** The key of its meaning, where it has one. */
  word?: string
  /** The declaration that a link names. */
  id?: string
}

const NAME = String.raw`[\p{L}_][\p{L}\p{N}_'!?]*`
const PIECE = new RegExp(
  String.raw`--.*|"(?:[^"\\]|\\.)*"|<;>|:=|\?_|[∀∃∧∨¬→↔∈≤≠×⟨⟩▸←·]|${NAME}(?:\.[\p{L}\p{N}_][\p{L}\p{N}_'!?]*)*|\d+(?![\p{L}\p{N}_])`,
  "gu",
)
/** A name that stands by itself, and is not the part of another that follows a dot. */
const LONE = new RegExp(String.raw`(?<![\p{L}\p{N}_'!?.])${NAME}(?!\.[\p{L}\p{N}_])`, "gu")

/** Where a name for a value or a fact is first given. The first group of each holds the new names. */
const GIVES = [
  // (a b : T), {a b : T} and [inst : T].
  String.raw`[({⦃[]\s*((?:${NAME}\s+)+):(?!=)`,
  String.raw`[∀∃]\s*([^,:∈<≤≠=]*)`,
  String.raw`\bfun\b([^\n]*?)(?:=>|↦)`,
  String.raw`\b(?:intro|rename_i)\b([^\n;<)|]*)`,
  String.raw`\b(?:rintro|rcases[^\n]*?\bwith|obtain)\b((?:[^\n;:<]|\n(?=[^⟨]*⟩))*)`,
  String.raw`\b(?:have|let|suffices|set)\b([^\n:←=]*)(?::|←|=)`,
  String.raw`\b(?:by_cases|cases|induction|generalize|match|if)\s+(${NAME})\s*:(?!=)`,
].map((pattern) => new RegExp(pattern, "gu"))
/** A case, with what it gives names to. The name of its form comes first after cases and induction. */
const CASE = new RegExp(String.raw`\|\s*([^|\n]*?)=>`, "gu")
const FORM = new RegExp(String.raw`^@?(${NAME})(?=\s|$)`, "u")
const WITH = /\b(match|cases|induction)\b[^|]*?\bwith\b|\bfun(?=\s*\|)/gu
/** A single capital letter is a value that the file names once for all its claims, and not a type. */
const LETTER = /^\p{Lu}['\d]*$/u

/** Goes through a source once for what its words cannot say one by one. */
function survey(source: string) {
  // Comments and text in quotes give no names. They keep their room, so that every place stays true.
  const code = source.replaceAll(/\/-[\s\S]*?-\/|--.*|"(?:[^"\\\n]|\\.)*"/g, (text) =>
    text.replaceAll(/[^\n]/g, " "),
  )
  const bound = new Set(GIVEN)
  /** Where the name of a form stands in a case or in a definition. */
  const forms = new Set<number>()
  const give = (names: string) => {
    for (const { 0: name, index } of names.matchAll(LONE)) {
      if (name === "_" || KEYWORDS.has(name) || TYPES.has(name)) continue
      // A fact is often called ok as well. It is a form only when a value comes after it.
      const isFact = name === "ok" && /^\s*(?:[,⟩|:;)]|$)/u.test(names.slice(index + name.length))
      if (isFact || !CTORS.has(name)) bound.add(name)
    }
  }
  for (const pattern of GIVES) for (const [, names = ""] of code.matchAll(pattern)) give(names)
  /** How far the line of a place is set in. */
  const depthAt = (index: number) =>
    /^[ ·]*/.exec(code.slice(code.lastIndexOf("\n", index - 1) + 1))?.[0].length ?? 0
  const openers = [...code.matchAll(WITH)].map(({ index, 1: word }) => ({
    index,
    word,
    depth: depthAt(index),
  }))
  for (const { index, 0: whole, 1: names = "" } of code.matchAll(CASE)) {
    const depth = depthAt(index)
    const opener = openers.findLast((item) => item.index < index && item.depth <= depth)?.word
    const form = FORM.exec(names)?.[1]
    const isForm =
      form !== undefined &&
      form !== "_" &&
      (opener === "cases" || opener === "induction"
        ? true
        : // In a match, a lone name stands for whatever comes. One with more after it is a form.
          CTORS.has(form) || /^\s+[\p{L}_⟨(]/u.test(names.slice(names.indexOf(form) + form.length)))
    if (isForm) forms.add(index + whole.indexOf(names) + names.indexOf(form))
    // A type may follow a name here, as in (h : a = b), and it gives nothing.
    give((isForm ? names.replace(form, "") : names).replaceAll(/(?<!:):(?!:)[^)]*/g, ""))
  }
  if (/^\s*(?:(?:private|protected)\s+)?inductive\b/u.test(code.replace(/^\s*@\[[^\]]*\]/u, "")))
    for (const { index, 0: whole, 1: name = "" } of code.matchAll(
      new RegExp(String.raw`\|\s*(${NAME})`, "gu"),
    ))
      forms.add(index + whole.length - name.length)
  return { bound, forms }
}

/** Cuts Lean source into lines, and each line into the pieces that are shown in a way of their own. */
export function readLean(source: string, links: readonly Link[]): Token[][] {
  let inComment = false
  let lineStart = 0
  const pattern = patterns()
  const { bound, forms } = survey(source)
  return source.split("\n").map((line, row) => {
    const offset = lineStart
    lineStart += line.length + 1
    if (inComment || line.trimStart().startsWith("/-")) {
      inComment = !line.includes("-/")
      return [{ at: 0, text: line, kind: "comment" }]
    }
    const tokens: Token[] = []
    /** What a name is, by the code around it. */
    const kindOf = (text: string, start: number): Kind | undefined => {
      const before = line.slice(0, start)
      const last = text.split(".").at(-1) ?? text
      if (DEFINES.has(/(\S+)\s+$/u.exec(before)?.[1] ?? "")) return "def"
      if (forms.has(offset + start)) return "ctor"
      if (before.endsWith("."))
        // After a name or a closed bracket, a dot leads to a part of it. By itself, it makes a value.
        return /(?:^|[\s([{⟨,@!])\.$/u.test(before) && /^\p{Ll}/u.test(text) ? "ctor" : undefined
      if (bound.has(text) || LETTER.test(text)) return "bound"
      if (TYPES.has(text)) return "type"
      // Other names can end in ok too, such as Node.ok, which is a check.
      if (CTORS.has(last) && (last !== "ok" || /^(?:Except\.)?ok$/.test(text))) return "ctor"
      return /^\p{Lu}/u.test(last) ? "type" : undefined
    }
    const plain = (from: number, to: number) => {
      let at = from
      const push = (start: number, token: Omit<Token, "at">) => {
        if (start > at) tokens.push({ at, text: line.slice(at, start) })
        tokens.push({ at: start, ...token })
        at = start + token.text.length
      }
      for (const piece of line.slice(from, to).matchAll(PIECE)) {
        const [text] = piece
        const start = from + piece.index
        if (text.startsWith("--")) {
          push(start, { text, kind: "comment" })
          continue
        }
        if (/^["\d]/.test(text)) {
          // The number in h.1 is a part of h.
          if (!/[\p{L}\p{N}_.'⟩)\]]$/u.test(line.slice(0, start)) || text.startsWith('"'))
            push(start, { text, kind: "number" })
          continue
        }
        const key = keyOf(
          text,
          line.slice(0, start),
          line.slice(start + text.length),
          pattern.isOpen(),
        )
        pattern.pass(text)
        const word = meaningOf(key) === undefined ? {} : { word: key }
        if (Object.hasOwn(SIGNS, text)) {
          push(start, { text, kind: "sign", ...word })
          continue
        }
        const isPart = line[start - 1] === "."
        const isStep = /(?:^|by|·|;|>|\()\s*$/u.test(line.slice(0, start))
        const isTactic = TACTICS.has(text) && key !== "" && (isStep || !AT_START.has(text))
        if (!isPart && (KEYWORDS.has(text) || isTactic)) {
          push(start, { text, kind: KEYWORDS.has(text) ? "keyword" : "tactic", ...word })
          continue
        }
        const [first = text] = text.split(".")
        // Of V.get, only V is the name that was given here.
        if (!isPart && first !== text && (bound.has(first) || LETTER.test(first))) {
          push(start, { text: first, kind: "bound" })
          continue
        }
        const kind = kindOf(text, start)
        if (kind !== undefined) push(start, { text, kind, ...(isPart ? {} : word) })
      }
      if (to > at) tokens.push({ at, text: line.slice(at, to) })
    }
    let at = 0
    for (const [, start, end, id] of links
      .filter(([on]) => on === row)
      .toSorted((a, b) => a[1] - b[1])) {
      if (start < at) continue
      plain(at, start)
      const text = line.slice(start, end)
      const kind = kindOf(text, start)
      tokens.push({ at: start, text, ...(kind === undefined ? {} : { kind }), id })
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
