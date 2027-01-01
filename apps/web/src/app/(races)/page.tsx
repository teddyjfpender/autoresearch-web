import type { Metadata } from "next"

import { isListed, LEAD_MISSION } from "@/data/listed"
import { getStwoEthereumChallenge } from "@/data/stwo-ethereum/source"
import { HomeScreen } from "@/features/home/home-screen"
import { getMissions } from "@/lib/mission-list"
import { routes } from "@/lib/routes"
import { stwoEthereumShare } from "@/lib/share"

export const revalidate = 300

/** A link to the home page previews the mission it leads with. */
export async function generateMetadata(): Promise<Metadata> {
  const lead = await getStwoEthereumChallenge(LEAD_MISSION)
  return lead ? stwoEthereumShare(lead, routes.home) : {}
}

export default async function HomePage() {
  const missions = (await getMissions()).filter((mission) => isListed(mission.key))
  return <HomeScreen missions={missions} />
}
