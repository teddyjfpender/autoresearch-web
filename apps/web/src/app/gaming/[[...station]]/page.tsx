import "@/features/console/console.css"
import "@/features/live/live.css"

import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { ThemeToggle } from "@autoresearch/ui/components/theme-toggle"

import { Jump } from "@/features/console/jump"
import { TopBar } from "@/features/console/top-bar"
import { GamesConsole } from "@/features/live/games-console"
import { getCrew } from "@/lib/crew"
import { pageShare } from "@/lib/share"
import type { StackManifest } from "@/lib/stack-manifest"

import games from "../../../../public/games.json"

const manifest: StackManifest = games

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
    name === undefined ? "Gaming · autoresearch.fun" : `${name} · Gaming · autoresearch.fun`,
    role ??
      "Open research on one shared game world, with Unstable Release. See what has improved at each station, then hand the next step to your agent.",
    `https://gaming.autoresearch.fun/${id}`,
  )
}

export function generateStaticParams() {
  return [{ station: [] }, ...Object.keys(manifest.nodes).map((id) => ({ station: [id] }))]
}

export const revalidate = 300
// Any other address gets the finished page for a lost visitor. notFound() would send an empty one.
export const dynamicParams = false

export default async function Gaming({ params }: Props) {
  const initial = openIn((await params).station)
  if (initial === undefined) notFound()
  const crew = await getCrew()
  return (
    <main id="main" className="stack">
      <TopBar back={{ label: "autoresearch.fun", href: "https://autoresearch.fun" }}>
        <Jump
          site="gaming"
          inPlace
          destinations={Object.entries(manifest.nodes).map(([id, [name = id]]) => ({
            name,
            url: `/${id}`,
            group: "Station",
          }))}
        />
        <ThemeToggle />
        <a href="/games.json" aria-label="Download manifest" download>
          <span className="hidden sm:inline">Manifest </span>↓
        </a>
      </TopBar>
      <header>
        <div>
          <small>
            Open research / with <a href="https://unstablerelease.com">Unstable Release</a>
          </small>
          <h1>
            Gaming<span>.</span>
          </h1>
        </div>
        <div>
          <small>{manifest.status}</small>
          <p>{manifest.objective}.</p>
        </div>
      </header>
      <GamesConsole initial={initial} crew={crew} />
      <section>
        <small>02 / How a change counts</small>
        <h2>Same game, better build.</h2>
        <div className="protocol">
          <p>
            <b>01 · Hold still</b>Fix the camera, clock, seed and recorded inputs. Only the change
            itself may differ between the two builds.
          </p>
          <p>
            <b>02 · Show it</b>Render both builds from the same view. Each new version joins the
            last, so anyone can watch the work add up.
          </p>
          <p>
            <b>03 · Price it</b>Report what it costs in time, triangles and bytes on named hardware.
            A better picture that slows the game is a trade, so say so.
          </p>
        </div>
        <p className="note">
          Unstable Release measured every figure here on its own game, Unstable Royale. Nobody
          outside the studio has repeated them yet.{" "}
          <a href="https://royale.unstablerelease.com">Play the beta ↗</a>
        </p>
      </section>
    </main>
  )
}
