import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { DOMAINS } from "@/data/domains"
import { getChallenges, getSite } from "@/data/source"
import { DomainHero } from "@/features/domain/domain-hero"
import { MissionSections } from "@/features/domain/mission-sections"
import { getMissions } from "@/lib/mission-list"

interface Props {
  params: Promise<{ domain: string }>
}

export const revalidate = 300
// Any other address gets the finished page for a lost visitor. notFound() would send an empty one.
export const dynamicParams = false

export function generateStaticParams() {
  return DOMAINS.map((domain) => ({ domain: domain.id }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { domain } = await params
  const area = DOMAINS.find((item) => item.id === domain)
  return area ? { title: area.name, description: area.summary } : {}
}

/** One research area's page, served at <area>.autoresearch.fun by the proxy. */
export default async function DomainPage({ params }: Props) {
  const { domain } = await params
  const area = DOMAINS.find((item) => item.id === domain)
  if (area === undefined) notFound()
  const [site, challenges, all] = await Promise.all([getSite(), getChallenges(), getMissions()])
  const missions = all.filter((mission) => mission.domain === area.id)
  const propose =
    challenges.find((item) => item.slug === site.featuredChallenge)?.links.discussions ??
    "https://github.com/teddyjfpender"

  return (
    <>
      <DomainHero area={area} missions={missions} />
      <MissionSections area={area} missions={missions} proposeUrl={propose} />
    </>
  )
}
