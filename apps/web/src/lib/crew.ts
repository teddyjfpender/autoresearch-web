import { z } from "zod"

import type { StationId } from "./station"

export interface CrewMember {
  login: string
  avatarUrl: string
  /** What they are working on. */
  url: string
}

export type Crew = Partial<Record<StationId, CrewMember[]>>

/**
 * Anyone can open an issue, so the site shows only those a maintainer has given this label.
 * Without it, any account could put its name on the home page.
 */
const LABEL = "on the map"

const issue = z.object({
  title: z.string(),
  html_url: z.url(),
  user: z.object({ login: z.string(), avatar_url: z.url() }).nullable(),
})

/**
 * Who is working on each station, from one GitHub request for the whole stack. Null when GitHub
 * does not answer. That is not the same as nobody being there, so the page then says nothing.
 */
export async function getCrew(): Promise<Crew | null> {
  const token = process.env["GITHUB_READ_TOKEN"]
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" }
  if (token !== undefined && token !== "") headers["Authorization"] = `Bearer ${token}`
  try {
    const response = await fetch(
      `https://api.github.com/repos/teddyjfpender/autoresearch-web/issues?state=open&per_page=100&labels=${encodeURIComponent(LABEL)}`,
      { headers, next: { revalidate: 300 } },
    )
    if (!response.ok) return null
    const crew: Record<string, CrewMember[]> = {}
    for (const { title, html_url: url, user } of issue.array().parse(await response.json())) {
      const id = /^\[([a-z0-9-]+)\]/.exec(title)?.[1]
      if (id === undefined || user === null) continue
      const members = (crew[id] ??= [])
      if (!members.some((member) => member.login === user.login))
        members.push({ login: user.login, avatarUrl: user.avatar_url, url })
    }
    return crew
  } catch {
    return null
  }
}
