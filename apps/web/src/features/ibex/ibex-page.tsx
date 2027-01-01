import type { IbexChallenge } from "@/data/ibex/source"

import { IbexAbout } from "./ibex-about"
import { IbexDetails } from "./ibex-details"
import { IbexView } from "./ibex-view"

/** The Ibex RISC-V core mission. */
export function IbexPage({ challenge }: { challenge: IbexChallenge }) {
  return (
    <IbexView
      challenge={challenge}
      about={<IbexAbout challenge={challenge} />}
      details={<IbexDetails challenge={challenge} />}
    />
  )
}
