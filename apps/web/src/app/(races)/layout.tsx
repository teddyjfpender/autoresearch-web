import { SmoothScroll } from "@/features/site/smooth-scroll"
import type { Metadata } from "next"
import { SiteFooter } from "@/features/site/site-footer"
import { SiteHeader } from "@/features/site/site-header"
import { agentPrompt } from "@/lib/prompt"
import type { ReactNode } from "react"
import { getCircuitChallenges } from "@/data/circuit/source"
import { getScriptChallenges } from "@/data/script/source"
import { getChallenges, getSite } from "@/data/source"

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite()
  const siteUrl = process.env["SITE_URL"] ?? "https://autoresearch-web-lac.vercel.app"
  return {
    metadataBase: new URL(siteUrl),
    title: { default: `${site.name} · ${site.tagline}`, template: `%s · ${site.name}` },
    description: site.summary,
    openGraph: { title: site.tagline, description: site.summary, type: "website" },
  }
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [site, challenges, circuits, scripts] = await Promise.all([
    getSite(),
    getChallenges(),
    getCircuitChallenges(),
    getScriptChallenges(),
  ])
  if (!challenges.some((challenge) => challenge.slug === site.featuredChallenge))
    throw new Error("Featured challenge is missing")
  return (
    <>
      <SmoothScroll />
      <SiteHeader
        name={site.name}
        featuredSlug={site.featuredChallenge}
        challenges={[
          ...challenges.map((challenge) => ({
            slug: challenge.slug,
            name: challenge.name,
            prompt: agentPrompt(challenge),
          })),
          ...circuits.map((challenge) => ({
            slug: challenge.slug,
            name: challenge.name,
            prompt: challenge.agentPrompt,
            note: "Submissions are open. The repository's CI judge validates and records every pull request.",
            kind: "circuit" as const,
          })),
          ...scripts.map((challenge) => ({
            slug: challenge.slug,
            name: challenge.name,
            prompt: challenge.agentPrompt,
            note: "Submissions are open. The repository's CI judge validates and records every pull request.",
            kind: "script" as const,
          })),
        ]}
      />
      <main id="main">{children}</main>
      <SiteFooter site={site} challenges={challenges} circuits={circuits} scripts={scripts} />
    </>
  )
}
