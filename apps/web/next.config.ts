import type { NextConfig } from "next"

const config: NextConfig = {
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: "starknet[.]autoresearch[.]fun" }],
        destination: "/starknet",
        permanent: false,
      },
    ]
  },
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@autoresearch/ui"],
  typedRoutes: true,
}

export default config
