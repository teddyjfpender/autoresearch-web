import { Jump } from "@/features/atlas/jump"
import { ThemeToggle } from "@autoresearch/ui/components/theme-toggle"
import { Domains } from "./domains"
import Link from "next/link"
import stack from "../../../public/starknet.json"
import { getCrew } from "@/lib/crew"
import { Atlas } from "@/features/atlas/atlas"
import { STARKNET_MAP } from "@/features/atlas/starknet-map"
import "@/features/atlas/atlas.css"

export const metadata = { title: "Starknet · autoresearch.fun", description: stack.objective }

export const revalidate = 300

export default async function Stack() {
  const crew = await getCrew()
  return (
    <main id="main" className="stack">
      <nav>
        <a href="https://autoresearch.fun">↖ autoresearch.fun</a>
        <div className="flex items-center gap-1">
          <Jump manifest={stack} />
          <ThemeToggle />
          <a href="/starknet.json" aria-label="Download manifest" download>
            <span className="hidden sm:inline">Manifest </span>↓
          </a>
        </div>
      </nav>
      <header>
        <div>
          <small>Open research / Stack atlas</small>
          <h1>
            Starknet<span>.</span>
          </h1>
        </div>
        <div>
          <small>Proposed objective · {stack.status}</small>
          <p>{stack.objective}.</p>
        </div>
      </header>
      <Atlas map={STARKNET_MAP} crew={crew} />
      <section className="domains">
        <small>02 / Inside Perseverance</small>
        <h2>From admission to state.</h2>
        <p>
          Inspect each responsibility to see what to measure. This conceptual view separates node
          work from the proof benchmark.
        </p>
        <Domains />
        <div className="stages">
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
            <details key={title}>
              <summary>
                <small>0{index + 1}</small>
                {title}
              </summary>
              <p>{role}</p>
              <b>{metric}</b>
            </details>
          ))}
        </div>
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
