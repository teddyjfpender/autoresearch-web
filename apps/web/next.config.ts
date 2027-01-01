import type { NextConfig } from "next"

import games from "./public/games.json" with { type: "json" }
import starknet from "./public/starknet.json" with { type: "json" }

/** What each subdomain serves without the first part of the address. Files keep their own. */
const SITES = {
  starknet: ["proofs", ...Object.keys(starknet.nodes)],
  gaming: Object.keys(games.nodes),
}

const config: NextConfig = {
  rewrites() {
    return Promise.resolve({
      beforeFiles: Object.entries(SITES).flatMap(([site, pages]) =>
        ["", ...pages.map((page) => `/${page}`)].map((path) => ({
          source: path === "" ? "/" : path,
          has: [{ type: "host" as const, value: `${site}[.]autoresearch[.]fun` }],
          destination: `/${site}${path}`,
        })),
      ),
      afterFiles: [],
      fallback: [],
    })
  },
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@autoresearch/ui"],
  typedRoutes: true,
  redirects: () =>
    Promise.resolve([
      { source: "/challenges/:path*", destination: "/missions/:path*", permanent: true },
      // Files keep their place under /games, and each has a dot in its name.
      { source: "/games/:station([a-z0-9-]+)", destination: "/gaming/:station", permanent: true },
      { source: "/games", destination: "/gaming", permanent: true },
    ]),
}

export default config
