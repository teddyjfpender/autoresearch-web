import Link from "next/link"
import stack from "../../../public/starknet.json"
import { Atlas } from "./atlas"
import "./stack.css"

export const metadata = { title: "Starknet · autoresearch.fun", description: stack.objective }

export default function Stack() {
  return (
    <main id="main" className="stack">
      <nav>
        <a href="https://autoresearch.fun">↖ autoresearch.fun</a>
        <a href="/starknet.json" download>
          Manifest ↓
        </a>
      </nav>
      <header>
        <div>
          <small>01 / Open engineering</small>
          <h1>
            Starknet<span>.</span>
          </h1>
        </div>
        <div>
          <small>Proposed objective · {stack.status}</small>
          <p>{stack.objective}.</p>
        </div>
      </header>
      <Atlas />
      <section>
        <small>02 / First shared experiment</small>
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
        <Link href="/challenges/stwo-cuda">See the existing prover race ↗</Link>
      </section>
    </main>
  )
}
