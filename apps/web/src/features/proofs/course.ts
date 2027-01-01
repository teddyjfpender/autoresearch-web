import type { Tour } from "./claim"
import type { Course } from "./reading"

const KEY = "proofs-read"
const listeners = new Set<() => void>()
const stored = () => {
  try {
    return window.localStorage.getItem(KEY) ?? ""
  } catch {
    return ""
  }
}
const listOf = (text: string): readonly string[] => (text === "" ? [] : text.split(" "))

/** The claims of the course that were opened in this browser, in order, with the last one at the end. */
export const opened = {
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  get: stored,
  listOf,
  add: (id: string) => {
    try {
      const others = listOf(stored()).filter((other) => other !== id)
      window.localStorage.setItem(KEY, [...others, id].join(" "))
    } catch {
      // Without storage the map offers the first claim again, which is a good place to start.
    }
    for (const listener of listeners) listener()
  },
}

/** Where a claim stands in the course, or in the reading beside it. */
export function placeIn({ parts, further }: Course, id: string) {
  const order = parts.flatMap(({ claims }) => claims)
  const at = order.indexOf(id)
  const index = parts.findIndex(({ claims }) => claims.includes(id))
  const part = parts[index]
  return {
    /** Its part, counted from 1, with its place there. Null for further reading. */
    part: part === undefined ? null : { ...part, number: index + 1, step: part.claims.indexOf(id) },
    before: order[at - 1],
    after: at === -1 ? undefined : order[at + 1],
    why: further.find((item) => item.id === id)?.why,
  }
}

/** The claim of the course that some further reading belongs to, which its own text names. */
export function rootOf(
  course: Course,
  labels: (id: string) => string,
  id: string,
): string | undefined {
  const why = course.further.find((item) => item.id === id)?.why
  if (why === undefined) return id
  const all = [...course.parts.flatMap(({ claims }) => claims), ...course.further.map((f) => f.id)]
  // The name after “Read it after” comes last, and it is the one to go back to.
  const named = all
    .map((other) => ({ other, at: why.lastIndexOf(`“${labels(other)}”`) }))
    .filter(({ other, at }) => at !== -1 && other !== id)
    .toSorted((a, b) => b.at - a.at)[0]
  return named === undefined ? undefined : rootOf(course, labels, named.other)
}

/** The tour that walks a part back from its result, offered once the part has been read. */
export const tourOf = (tours: readonly Tour[], claims: readonly string[]) =>
  tours.findIndex(({ steps: [first] }) => first !== undefined && claims.includes(first))
