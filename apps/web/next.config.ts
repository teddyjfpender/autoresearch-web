import type { NextConfig } from "next"

const config: NextConfig = {
  rewrites() {
    return Promise.resolve({
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host" as const, value: "starknet[.]autoresearch[.]fun" }],
          destination: "/starknet",
        },
      ],
      afterFiles: [],
      fallback: [],
    })
  },
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@autoresearch/ui"],
  typedRoutes: true,
}

export default config
