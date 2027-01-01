import type { QsbChallenge } from "@/data/qsb/source"

import { QsbAbout } from "./qsb-about"
import { QsbDetails } from "./qsb-details"
import { QsbView } from "./qsb-view"

/** The QSB design mission. */
export function QsbPage({ challenge }: { challenge: QsbChallenge }) {
  return (
    <QsbView
      challenge={challenge}
      about={<QsbAbout challenge={challenge} />}
      details={<QsbDetails challenge={challenge} />}
    />
  )
}
