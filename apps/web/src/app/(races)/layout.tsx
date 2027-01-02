import type { Metadata } from "next"
import type { ReactNode } from "react"

import { SiteFooter } from "@/features/site/site-footer"
import { SiteHeader } from "@/features/site/site-header"
import { agentPrompt } from "@/lib/prompt"
import { missionHref } from "@/lib/domain-url"
import { routes } from "@/lib/routes"
import { SHARE_CARD } from "@/lib/share"
import { SmoothScroll } from "@/features/site/smooth-scroll"
import { isListed, LEAD_MISSION } from "@/data/listed"
import { getCircuitChallenges } from "@/data/circuit/source"
import { getChallenges, getSite } from "@/data/source"
import { getQsbChallenges } from "@/data/qsb/server"
import { getIbexChallenges } from "@/data/ibex/source"
import { getStwoEthereumChallenges } from "@/data/stwo-ethereum/source"
import { getTurbineChallenges } from "@/data/turbine/source"

export async function generateMetadata(): Promise<Metadata> {
  const site = await getSite()
  const siteUrl = process.env["SITE_URL"] ?? "https://autoresearch.fun"
  return {
    metadataBase: new URL(siteUrl),
    title: { default: `${site.name} · ${site.tagline}`, template: `%s · ${site.name}` },
    description: site.summary,
    openGraph: SHARE_CARD,
    twitter: { card: "summary_large_image" },
  }
}

/** The site shell: header, footer and the mission feeds they list. Pages outside this group stand alone. */
export default async function RacesLayout({ children }: { children: ReactNode }) {
  const [site, challenges, circuits, turbines] = await Promise.all([
    getSite(),
    getChallenges(),
    getCircuitChallenges(),
    getTurbineChallenges(),
  ])
  const qsb = await getQsbChallenges()
  const ibex = await getIbexChallenges()
  const stwoEthereum = await getStwoEthereumChallenges()
  if (!challenges.some((challenge) => challenge.slug === site.featuredChallenge))
    throw new Error("Featured challenge is missing")
  return (
    <>
      <SmoothScroll />
      <SiteHeader
        name={site.name}
        featuredSlug={LEAD_MISSION}
        destinations={[
          ...stwoEthereum
            .filter((item) => item.slug === LEAD_MISSION)
            .map((item) => ({
              name: item.name,
              url: missionHref(item.slug),
              group: "Open now",
            })),
          { name: "How it works", url: routes.guide("how"), group: "Guide" },
        ]}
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
        ]}
      />
      <main id="main">{children}</main>
      <SiteFooter
        site={site}
        challenges={challenges.filter((item) => isListed(item.slug))}
        circuits={circuits.filter((item) => isListed(item.slug))}
        repositories={stwoEthereum
          .filter((item) => isListed(item.slug))
          .flatMap((item) => [
            ...(item.source.repoPublic
              ? [{ label: "Ethereum challenge repository", href: item.repo }]
              : []),
            { label: "stwo-zig prover", href: item.source.upstream },
          ])}
        turbines={[...stwoEthereum, ...qsb, ...turbines, ...ibex].filter((item) =>
          isListed(item.slug),
        )}
      />
    </>
  )
}
