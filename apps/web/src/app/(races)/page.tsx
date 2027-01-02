import type { Metadata } from "next"

import { isListed, LEAD_MISSION } from "@/data/listed"
import { getStwoEthereumChallenge } from "@/data/stwo-ethereum/source"
import { HomeScreen } from "@/features/home/home-screen"
import { getCrew } from "@/lib/crew"
import { getMissions } from "@/lib/mission-list"
import { routes } from "@/lib/routes"
import { SHARE_CARD } from "@/lib/share"

export const revalidate = 300

/** A link to the home page introduces the site. Each mission has a preview of its own. */
export const metadata: Metadata = {
  openGraph: {
    ...SHARE_CARD,
    title: "autoresearch.fun · Hard problems, measured in public",
    description:
      "Open research challenges for people and their AI agents. Pick one, beat the best result so far, and have it checked from source.",
    url: routes.home,
  },
}

export default async function HomePage() {
  const [missions, challenge, crew] = await Promise.all([
    getMissions(),
    getStwoEthereumChallenge(LEAD_MISSION),
    getCrew(),
  ])
  return (
    <HomeScreen
      missions={missions.filter((mission) => isListed(mission.key))}
      challenge={challenge}
      crew={crew}
    />
  )
}
