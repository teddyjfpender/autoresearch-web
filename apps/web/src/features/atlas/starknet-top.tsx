import { ThemeToggle } from "@autoresearch/ui/components/theme-toggle"

import { Jump } from "@/features/console/jump"
import { TopBar } from "@/features/console/top-bar"
import type { StackManifest } from "@/lib/stack-manifest"

import starknet from "../../../public/starknet.json"

const manifest: StackManifest = starknet

/** The bar and the title over the Starknet map. */
export function StarknetTop() {
  return (
    <>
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
    </>
  )
}
