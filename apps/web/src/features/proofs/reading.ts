import { readFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"
import { gunzip } from "node:zlib"

import course from "@/data/content/proof-course.json"
import guides from "@/data/content/proof-guide.json"
import notes from "@/data/content/proof-notes.json"
import type { Atlas, Declaration, Exercise } from "@/vendor/proof-atlas/index"

import { linkNames, statementEnd, type Link } from "./lean"
import { roomFor, type Room } from "./maths"

const unpack = promisify(gunzip)

/** One step of a proof: the lines it covers, counted from 1, and what they do in plain words. */
export interface Step {
  from: number
  to: number
  text: string
}
/** Lean to read, with the names in it that lead somewhere. */
export interface Code {
  text: string
  links: readonly Link[]
}
/** What the site says about a claim, beside what the atlas does. */
interface Guide {
  says: string
  matters: string
  not: string
  check: { question: string; answer: string }
  /** The example to open on, where it is not the first. Null where the atlas has one that shows nothing. */
  example?: number | null
}
interface Note {
  idea: string
  steps: readonly Step[]
}
export interface Reading {
  guide: Guide
  /** An idea that this claim is the first to need. */
  term?: { term: string; text: string } | undefined
  /** The whole source, where it is public. Otherwise only the statement, as Lean prints it. */
  code: Code
  isPublic: boolean
  /** Its first line in its file, and how many lines its statement takes where the proof follows. */
  start: number
  statement: number
  place: string
  url?: string | undefined
  note?: Note | undefined
  /** How much room its formulas take, which come after the page. */
  maths: Room
  given?: string | undefined
  then: readonly string[]
  /** It is an “if and only if”, and `then` holds its two sides. */
  isExact?: boolean
  example?: Pick<Exercise, "title" | "rows"> | undefined
  /** The claims on the map that its proof uses, by itself or through its helpers. */
  rests: readonly string[]
  /** The list of conditions that it is one of, when it is assumed and not proved. */
  within?: string | undefined
  also?: { id: string; text: string } | undefined
}
export interface Course {
  parts: readonly {
    id: string
    title: string
    /** What the map calls it: the name of its line, in most cases. */
    short: string
    question: string
    claims: readonly string[]
  }[]
  further: readonly { id: string; why: string }[]
  comparisons: readonly { title: string; ids: readonly string[]; text: string }[]
}
export interface Readings {
  course: Course
  readings: Readonly<Record<string, Reading>>
}

/** A statement laid out as it would be written: each condition by its name, then the conclusion. */
function statementOf(node: Declaration, known: readonly Declaration[]): Code {
  const binders = (node.binders ?? []).filter(({ label }) => label !== "self")
  const values = new Map<string, string[]>()
  for (const { label, type, hypothesis } of binders)
    if (!hypothesis) values.set(type, [...(values.get(type) ?? []), label])
  const set = [...values].map(([type, labels]) => `(${labels.join(" ")} : ${type})`)
  const given = binders
    .filter(({ hypothesis }) => hypothesis)
    .map(({ label, type }) => `(${label} : ${type})`)
  const name = node.name.split(".").at(-1) ?? node.name
  const lines = [`theorem ${name}`, ...(set.length === 0 ? [] : [set.join(" ")]), ...given]
  const text = [
    ...lines.map(
      (line, index) =>
        `${index === 0 ? "" : "    "}${line}${index === lines.length - 1 ? " :" : ""}`,
    ),
    ...(node.claim ?? node.signature).split("\n").map((line) => `  ${line}`),
  ]
  return linkNames(text.join("\n"), known, node.name.split(".").slice(0, -1).join("."))
}

/** Everything the page needs to teach the claims on the map. It is sent with the page. */
export async function proofReadings(): Promise<Readings> {
  const file = await readFile(path.join(process.cwd(), "public/proofs/atlas.json.gz"))
  const atlas = JSON.parse((await unpack(file)).toString()) as Atlas
  const nodes = new Map(atlas.nodes.map((node) => [node.id, node]))
  const stops = new Map(atlas.lines.flatMap((line) => line.stops.map((stop) => [stop.id, stop])))
  const comparisons = atlas.comparisons ?? []
  const ideas: Readonly<Record<string, { term: string; text: string }>> = course.ideas
  const guideOf: Readonly<Record<string, Guide>> = guides
  const noteOf: Readonly<Record<string, Note>> = notes

  /** The nearest claims on the map below a declaration. A claim hides what it rests on itself. */
  const restsOn = (id: string) => {
    const found = new Set<string>()
    const seen = new Set([id])
    const visit = (at: string) => {
      for (const use of nodes.get(at)?.body ?? []) {
        if (seen.has(use)) continue
        seen.add(use)
        if (stops.has(use)) found.add(use)
        else visit(use)
      }
    }
    visit(id)
    return [...found]
  }
  const read = (id: string, node: Declaration): Reading => {
    const stop = stops.get(id)
    const guide = guideOf[id]
    if (guide === undefined) throw new Error(`No guide for ${id}`)
    const { source, mentions = [] } = node
    const known = node.type.flatMap((use) => nodes.get(use) ?? [])
    const list = id.slice(0, id.lastIndexOf("."))
    const isProved =
      source === undefined || /^(?:\/-|\S*theorem|@\[|private|protected)/.test(source)
    const compared = comparisons.find(({ ids }) => ids.includes(id))
    return {
      guide,
      term: ideas[id],
      code:
        source === undefined
          ? statementOf(node, known)
          : {
              text: source,
              links: mentions.map(([other, line, from, to]): Link => [
                line - node.start,
                from,
                to,
                other,
              ]),
            },
      isPublic: source !== undefined,
      start: node.start,
      statement: source === undefined ? 0 : statementEnd(source),
      place: `${node.module.split(".").at(-1) ?? node.module}.lean`,
      url: node.url,
      note: source === undefined ? undefined : noteOf[id],
      maths: roomFor(id),
      given: stop?.reading?.given,
      then: stop?.reading?.parts ?? [],
      // Lean's own way to name them.
      isExact: node.name.endsWith("_iff"),
      example: guide.example === null ? undefined : stop?.exercise,
      rests: restsOn(id),
      within: !isProved && nodes.has(list) ? list : undefined,
      also:
        compared === undefined
          ? undefined
          : { id: compared.ids.find((other) => other !== id) ?? id, text: compared.text },
    }
  }
  return {
    course: { parts: course.parts, further: course.further, comparisons },
    readings: Object.fromEntries(
      [...stops.keys()].flatMap((id) => {
        const node = nodes.get(id)
        return node === undefined ? [] : [[id, read(id, node)]]
      }),
    ),
  }
}
