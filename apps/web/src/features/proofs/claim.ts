import { list, SITE, writePrompt } from "@/features/console/prompt"
import type { Atlas, Declaration, Exercise, Stop } from "@/vendor/proof-atlas/index"

/** What the page says about a declaration, and what an agent needs to work on it. */
export interface Claim {
  label: string
  /** The plain reading. Most declarations off the map have none. */
  text: string
  /** Where the claim stops. */
  note?: string | undefined
  kind: string
  project: string
  name: string
  module: string
  lean: string
  signature: string
  hypotheses: readonly string[]
  axioms: readonly string[]
  /** The first of the declarations its proof names, and how many there are. */
  uses: readonly string[]
  usesCount: number
  example?: string | undefined
  url?: string | undefined
}

/** A chain of claims, each of them used by the one before it. */
export interface Tour {
  title: string
  intro: string
  steps: readonly string[]
  /** What to look for at each step. */
  whys: readonly string[]
}

const MOST_USES = 40

/** The viewer names a declaration this way when nobody has given it a label. */
export function plainName(id: string) {
  const words = (id.split(".").at(-1) ?? id)
    .replaceAll("_", " ")
    .replaceAll(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

const cells = (row: readonly string[] | undefined) => (row ?? []).join(" ")

const exampleOf = ({ title, rows }: Exercise) =>
  `${title}\n${list(
    rows.map(({ choice, before, after, result, explanation }) =>
      [
        `${choice}:`,
        before === undefined ? "" : `before [${cells(before)}]`,
        after === undefined ? "" : `after [${cells(after)}]`,
        result === "" ? "" : `${result}.`,
        explanation,
      ]
        .filter((part) => part !== "")
        .join(" "),
    ),
  )}`

/** Everything in the atlas that the page uses, by declaration. */
export function claimsOf(atlas: Atlas) {
  const nodes = new Map(atlas.nodes.map((node) => [node.id, node]))
  const stops = new Map<string, Stop>([
    ...(atlas.notes ?? []).map((stop) => [stop.id, stop] as const),
    ...atlas.lines.flatMap((line) => line.stops.map((stop) => [stop.id, stop] as const)),
  ])
  const describe = (id: string, node: Declaration): Claim => {
    const stop = stops.get(id)
    const project = atlas.projects.find((item) => id.startsWith(`${item.id}/`))
    return {
      label: stop?.label ?? plainName(id),
      text: stop?.text ?? node.doc.replaceAll(/\*\*|`/g, "").trim(),
      note: stop?.note,
      kind: node.kind,
      project: project?.title ?? "",
      name: node.name,
      module: node.module,
      lean: project?.lean ?? "",
      signature: node.signature,
      hypotheses: (node.binders ?? [])
        .filter(({ hypothesis }) => hypothesis)
        .map(({ label, type }) => `${label} : ${type}`),
      axioms: node.axioms,
      uses: node.body.slice(0, MOST_USES).map((use) => nodes.get(use)?.name ?? use),
      usesCount: node.body.length,
      example: stop?.exercise === undefined ? undefined : exampleOf(stop.exercise),
      url: node.url,
    }
  }
  return (id: string) => {
    const node = nodes.get(id)
    return node === undefined ? undefined : describe(id, node)
  }
}

/** The address of a claim, opened to be read. */
export const fragmentOf = (id: string) => `#${new URLSearchParams({ id }).toString()}`

/** The same claim in a diagram of what it rests on, one level deep. The viewer writes its own the same way. */
export const diagramOf = (id: string) =>
  `#${new URLSearchParams({ id, layout: "tree", view: "proof", relation: "proof", depth: "1" }).toString()}`

export const tourFragment = (tour: number, step: number, id: string) =>
  `#${new URLSearchParams({ id, layout: "circle", view: "network", relation: "proof", tour: String(tour), step: String(step) }).toString()}`

const READ = "read"
/** The same place on a tour or a route, to be read instead of drawn. */
export const readingOf = (hash: string) => {
  const place = new URLSearchParams(hash.slice(1))
  place.set(READ, "1")
  return `#${place.toString()}`
}
/** And back to its drawing. */
export const drawingOf = (hash: string) => {
  const place = new URLSearchParams(hash.slice(1))
  place.delete(READ)
  return `#${place.toString()}`
}

/** What a fragment of the viewer names, as far as the page around it needs to know. */
export interface Place {
  id: string
  tour: number | null
  step: number
  /** The end of a planned route. */
  to: string | null
  /** The viewer's own map, which this page draws itself. */
  overview: boolean
  /** The claim is to be read, and not shown in the viewer. */
  reading: boolean
}

export function readPlace(hash: string): Place | null {
  const read = new URLSearchParams(hash.slice(1))
  const id = read.get("id")
  if (id === null || !/^(?:vm|hc)\/./.test(id)) return null
  const walking = read.get("view") === "network"
  const tour = walking && read.has("step") ? read.get("tour") : null
  const to = read.get("to")
  return {
    id,
    tour: tour === null ? null : Number(tour),
    step: Number(read.get("step")),
    to,
    overview: walking && tour === null && to === null,
    reading: !read.has("view") || read.has(READ),
  }
}

/** Everything an agent needs to work on a claim, in one message. */
export function claimPrompt(id: string, claim: Claim) {
  const { label, text, note, kind, project, name, module, lean, signature, url } = claim
  const more = claim.usesCount - claim.uses.length
  return writePrompt(
    `You are working on "${label}", a ${kind} of the ${project} project, checked by Lean ${lean}. It is part of the open proof atlas at ${SITE}/starknet/proofs.`,
    {
      "In plain words": [text, note === undefined ? "" : `Limit: ${note}`]
        .filter((part) => part !== "")
        .join("\n"),
      Statement: `Name: ${name}\nModule: ${module}\n\n${signature}`,
      Conditions: claim.hypotheses.length === 0 ? "None." : list(claim.hypotheses),
      "Worked example": claim.example ?? "",
      "What its proof names": `${
        claim.usesCount === 0
          ? "No other declaration in the atlas."
          : list(claim.uses) + (more > 0 ? `\n- and ${String(more)} more` : "")
      }\nAxioms: ${claim.axioms.length === 0 ? "none" : claim.axioms.join(", ")}`,
      Source: url ?? "The source is not public. Work from the statement.",
      Files: list([
        `${SITE}/starknet/proofs${fragmentOf(id)}`,
        `${SITE}/proofs/atlas.json.gz (this claim is "${id}")`,
      ]),
      Rules: `1. Read the conditions before you use the conclusion. It says nothing when they fail.
2. A proof is finished or it does not count. Leave no sorry, admit or native_decide, and add no axiom beyond those listed.
3. Keep the statement as it is. If you must weaken it, say so first.
4. Let Lean check the result. If you find a case that breaks the claim, report that instead.`,
      "Hand in":
        "A short report with what you proved or found, the exact statement, the axioms it uses and the command that checks it. Show it to me before you post anything.",
    },
  )
}

/** What the file with the formulas of a claim is called. An id has one slash in it. */
export const fileName = (id: string) => id.replace("/", "~")
