import type { StwoEthereumChallenge } from "@/data/stwo-ethereum/source"

import { EthAbout } from "./eth-about"
import { EthDetails } from "./eth-details"
import { EthView } from "./eth-view"

/** The Stwo Ethereum block-proving mission. */
export function StwoEthereumPage({ challenge }: { challenge: StwoEthereumChallenge }) {
  return (
    <EthView
      challenge={challenge}
      about={<EthAbout />}
      details={<EthDetails challenge={challenge} />}
    />
  )
}
