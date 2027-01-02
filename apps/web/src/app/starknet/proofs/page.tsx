import "@/features/console/console.css"
import "@/features/proofs/proofs.css"
import "@/features/proofs/reading.css"
import "katex/dist/katex.min.css"

import { ThemeToggle } from "@autoresearch/ui/components/theme-toggle"
import type { Metadata } from "next"

import { TopBar } from "@/features/console/top-bar"
import { ProofConsole, ProofJump } from "@/features/proofs/proof-console"
import { proofMap } from "@/features/proofs/proof-map"
import { proofReadings } from "@/features/proofs/reading"
import { routes } from "@/lib/routes"
import { pageShare } from "@/lib/share"

export const metadata: Metadata = pageShare(
  "Proof atlas · autoresearch.fun",
  "Follow claims about the Cairo VM and Hairy Cairo through the Lean proofs behind them.",
  "https://starknet.autoresearch.fun/proofs",
)

/** The server never sees a fragment, so this keeps the map out of sight while its claim is opened. */
const OPEN_AT_CLAIM =
  "if(location.hash.startsWith('#id='))document.documentElement.dataset.opening=''"

export default async function Proofs() {
  const [proofs, teaching] = await Promise.all([proofMap(), proofReadings()])
  return (
    <main id="main" className="stack proofs">
      {/* A fixed string of our own, with nothing in it from the page or its reader. */}
      {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
      <script dangerouslySetInnerHTML={{ __html: OPEN_AT_CLAIM }} />
      <TopBar back={{ label: "Starknet", href: routes.starknet }} title="Proof atlas">
        <ProofJump map={proofs.map} />
        <ThemeToggle />
      </TopBar>
      <ProofConsole proofs={proofs} teaching={teaching} />
    </main>
  )
}
