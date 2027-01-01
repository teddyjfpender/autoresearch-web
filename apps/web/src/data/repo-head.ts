import { z } from "zod"

import pins from "./content/repo-pins.json"

/** The newest commit of a repository's main branch. */
export interface RepoHead {
  sha: string
  date: string
}

const SHA = /^[0-9a-f]{40}$/
const commitSchema = z.object({
  sha: z.string().regex(SHA),
  commit: z.object({ committer: z.object({ date: z.iso.datetime() }) }),
})
const REVALIDATE_SECONDS = 60

/** GitHub's public commit feed. Unlike the API it has no hourly limit for anonymous readers. */
async function fromFeed(name: string): Promise<RepoHead> {
  const response = await fetch(`https://github.com/${name}/commits/main.atom`, {
    next: { revalidate: REVALIDATE_SECONDS },
  })
  if (!response.ok) throw new Error(`commit feed: ${String(response.status)}`)
  const entry = (await response.text()).split("<entry>")[1] ?? ""
  const sha = /Grit::Commit\/([0-9a-f]{40})</.exec(entry)?.[1]
  const date = /<updated>([^<]+)</.exec(entry)?.[1]
  if (sha === undefined || date === undefined) throw new Error("commit feed: no commit found")
  return { sha, date: new Date(date).toISOString() }
}

async function fromApi(name: string, token: string): Promise<RepoHead> {
  const response = await fetch(`https://api.github.com/repos/${name}/commits/main`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token === "" ? {} : { Authorization: `Bearer ${token}` }),
    },
    next: { revalidate: REVALIDATE_SECONDS },
  })
  if (!response.ok) throw new Error(`commit API: ${String(response.status)}`)
  const { sha, commit } = commitSchema.parse(await response.json())
  return { sha, date: commit.committer.date }
}

/**
 * Where to read a mission repository. Anonymous API calls share 60 requests an hour per address,
 * which builds used to run out of. So the API comes first only with a token, and a known good
 * commit (content/repo-pins.json) stands in when GitHub does not answer at all.
 */
export async function getRepoHead(name: string): Promise<RepoHead> {
  const token = process.env["GITHUB_READ_TOKEN"] ?? ""
  const api = () => fromApi(name, token)
  const feed = () => fromFeed(name)
  const problems: string[] = []
  for (const read of token === "" ? [feed, api] : [api, feed]) {
    try {
      return await read()
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error))
    }
  }
  const pin = (pins as Record<string, RepoHead | undefined>)[name]
  if (pin === undefined) throw new Error(`${name}: ${problems.join(", ")}`)
  console.warn(`${name}: reading pinned commit ${pin.sha.slice(0, 7)} (${problems.join(", ")})`)
  return pin
}
