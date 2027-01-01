import "@/features/console/console.css"
import "@/features/live/live.css"
import "@/features/live/runs.css"
import "@/features/atlas/starknet.css"

import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { ThemeToggle } from "@autoresearch/ui/components/theme-toggle"

import { StarknetConsole } from "@/features/atlas/starknet-console"
import { Jump } from "@/features/console/jump"
import { TopBar } from "@/features/console/top-bar"
import { Fold } from "@/features/fold/fold"
import { Folds } from "@/features/fold/folds"
import { getCrew } from "@/lib/crew"
import { pageShare } from "@/lib/share"
import type { StackManifest } from "@/lib/stack-manifest"

import starknet from "../../../../public/starknet.json"
import { Domains } from "./domains"

const manifest: StackManifest = starknet

interface Props {
  params: Promise<{ station?: string[] }>
}

/** The open station, null for the map itself, or undefined for an address that is neither. */
const openIn = ([id, ...rest]: string[] = []) =>
  id === undefined ? null : rest.length === 0 && Object.hasOwn(manifest.nodes, id) ? id : undefined

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { station } = await params
  const id = openIn(station) ?? ""
  const [name, , , role] = manifest.nodes[id] ?? []
  return pageShare(
    name === undefined ? "Starknet · autoresearch.fun" : `${name} · Starknet · autoresearch.fun`,
    role ??
      "Open research on the whole Starknet stack, from contracts to proofs. Open a station, see what it needs, then hand it to your agent.",
    `https://starknet.autoresearch.fun/${id}`,
  )
}

export function generateStaticParams() {
  return [{ station: [] }, ...Object.keys(manifest.nodes).map((id) => ({ station: [id] }))]
}

export const revalidate = 300

export default async function Starknet({ params }: Props) {
  const initial = openIn((await params).station)
  if (initial === undefined) notFound()
  const crew = await getCrew()
  return (
    <main id="main" className="stack">
      <TopBar back={{ label: "autoresearch.fun", href: "https://autoresearch.fun" }}>
        <Jump
          site="starknet"
          inPlace
          destinations={Object.entries(manifest.nodes).map(([id, [name = id]]) => ({
            name,
            url: `/${id}`,
            group: "Station",
          }))}
        />
        <ThemeToggle />
        <a href="/starknet.json" aria-label="Download manifest" download>
          <span className="hidden sm:inline">Manifest </span>↓
        </a>
      </TopBar>
      <header>
        <div>
          <small>Open research / Stack atlas</small>
          <h1>
            Starknet<span>.</span>
          </h1>
        </div>
        <div>
          <small>Proposed objective · {manifest.status}</small>
          <p>{manifest.objective}.</p>
        </div>
      </header>
      <StarknetConsole initial={initial} crew={crew} />
      <section className="domains">
        <small>02 / Inside Perseverance</small>
        <h2>From admission to state.</h2>
        <p>
          Inspect each responsibility to see what to measure. This conceptual view separates node
          work from the proof benchmark.
        </p>
        <Domains />
        <Folds className="stages">
          {[
            [
              "RPC",
              "Serve reads and receive submissions.",
              "p95 response time by method and queue depth",
            ],
            [
              "Admission",
              "Validate and queue transactions.",
              "Time to acceptance and rejected transactions by reason",
            ],
            [
              "Block production",
              "Order a batch and prepare a candidate.",
              "Batch fill time and block construction latency",
            ],
            [
              "Execution",
              "Run the ordered batch and derive the state diff.",
              "Receipts per second and re-execution rate",
            ],
            ["Consensus", "Reach agreement on the proposed block.", "Time to decision by round"],
            ["State", "Persist the agreed transition.", "Commit latency and bytes written"],
            [
              "Sync",
              "Catch up from peers and check local state.",
              "Verified blocks per second and head lag",
            ],
            [
              "Signatures",
              "Check signatures at the relevant protocol boundaries.",
              "Validation time by transaction type",
            ],
          ].map(([title, role, metric], index) => (
            <Fold
              key={title}
              name="stages"
              summary={
                <>
                  <small>0{index + 1}</small>
                  {title}
                </>
              }
            >
              <p>{role}</p>
              <b>{metric}</b>
            </Fold>
          ))}
        </Folds>
      </section>
      <section>
        <small>03 / First shared experiment</small>
        <h2>Reproduce one block.</h2>
        <div className="protocol">
          <p>
            <b>01 · Pin</b>Publish a redistributable block, parent state, protocol version, expected
            receipts and root. Pin hardware, commands and every repository SHA.
          </p>
          <p>
            <b>02 · Replay</b>Time execution through verification on one monotonic clock. Keep
            acquisition separate. Report cold and warm runs, peak memory and every failure.
          </p>
          <p>
            <b>03 · Reproduce</b>Have a second runner repeat the baseline. Expand to a frozen block
            set before ranking p95. Reject mismatches and disclose every fallback.
          </p>
        </div>
        <Link href="https://autoresearch.fun/missions/stwo-cuda">
          See the existing prover race ↗
        </Link>
      </section>
    </main>
  )
}
