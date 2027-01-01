import "server-only"

import { cache } from "react"

import { buildBoard, type RepoReader } from "./build"
import { fallbackBoard, makeChallenge, type QsbBoard, type QsbChallenge } from "./source"

const OWNER = "teddyjfpender"
const NAME = "qsb-research"
const BRANCH = "main"
/** How often the branch head is re-checked. Files are fetched by commit, so they never go stale. */
const REVALIDATE_SECONDS = 300

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  }
  const token = process.env["GITHUB_READ_TOKEN"]
  if (token !== undefined && token !== "") h["Authorization"] = `Bearer ${token}`
  return h
}

async function json<T>(url: string, revalidate: number | false): Promise<T> {
  const response = await fetch(url, {
    headers: headers(),
    next: revalidate === false ? { revalidate: false } : { revalidate },
  })
  if (!response.ok) throw new Error(`${url}: ${String(response.status)}`)
  return (await response.json()) as T
}

/** qsb-research's main branch, read from GitHub. */
async function liveBoard(): Promise<QsbBoard> {
  const head = await json<{ sha: string }>(
    `https://api.github.com/repos/${OWNER}/${NAME}/commits/${BRANCH}`,
    REVALIDATE_SECONDS,
  )
  const tree = await json<{ tree: { path: string; type: string }[]; truncated: boolean }>(
    `https://api.github.com/repos/${OWNER}/${NAME}/git/trees/${head.sha}?recursive=1`,
    false,
  )
  if (tree.truncated) throw new Error("qsb-research tree listing truncated")

  const raw = async (path: string): Promise<Response> => {
    const response = await fetch(
      `https://raw.githubusercontent.com/${OWNER}/${NAME}/${head.sha}/${path}`,
      // Immutable at a commit: cache indefinitely.
      { next: { revalidate: false } },
    )
    if (!response.ok) throw new Error(`${path}: ${String(response.status)}`)
    return response
  }
  const reader: RepoReader = {
    paths: tree.tree.filter((t) => t.type === "blob").map((t) => t.path),
    read: async (path) => (await raw(path)).text(),
    digest: async (path) => {
      const bytes = await (await raw(path)).arrayBuffer()
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
      return [...hash]
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
        .slice(0, 16)
    },
  }
  return buildBoard(reader, {
    repo: `${OWNER}/${NAME}`,
    ref: BRANCH,
    commit: head.sha,
    originCommit: head.sha,
    published: true,
  })
}

/** The live board, or the bundled snapshot if GitHub can't be read. */
const loadBoard = cache(async (): Promise<QsbBoard> => {
  try {
    return await liveBoard()
  } catch (error) {
    console.warn("[qsb] falling back to the bundled snapshot:", error)
    return fallbackBoard
  }
})

export const getQsbChallenges = cache(async (): Promise<QsbChallenge[]> => [
  makeChallenge(await loadBoard()),
])

export const getQsbChallenge = cache(
  async (slug: string): Promise<QsbChallenge | null> =>
    (await getQsbChallenges()).find((item) => item.slug === slug) ?? null,
)
