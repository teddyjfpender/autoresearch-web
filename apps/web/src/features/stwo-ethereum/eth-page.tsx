import type { StwoEthereumChallenge } from "@/data/stwo-ethereum/source"

import { OPEN_STATION, STACK } from "@/data/stack"
import { routes } from "@/lib/routes"
import type { StationProgress } from "@/lib/stack-manifest"
import starknet from "../../../public/starknet.json"
import { EthAbout } from "./eth-about"
import { EthDetails } from "./eth-details"
import { EthView } from "./eth-view"

/** What the map shows, which is made from this mission's own data, so the two pages always agree. */
const progress: StationProgress = starknet.progress.rv64

/** The station this mission is on the Starknet map, and the colour of its line there. */
const station = {
  href: routes.station(OPEN_STATION),
  color: STACK.find((line) => line.challenges.some(({ id }) => id === OPEN_STATION))?.color,
}

/** The Stwo Ethereum block-proving mission. */
export function StwoEthereumPage({ challenge }: { challenge: StwoEthereumChallenge }) {
  return (
    <EthView
      challenge={challenge}
      progress={progress}
      station={station}
      about={<EthAbout />}
      details={<EthDetails challenge={challenge} />}
    />
  )
}
