import { NextResponse, type NextRequest } from "next/server"

import { isDomainId } from "@/data/domains"

/**
 * Serves each research area on its own subdomain: quantum.autoresearch.fun/ shows the
 * /domains/quantum page. Other paths (challenge pages, assets) pass through unchanged, so
 * quantum.autoresearch.fun/missions/femoco works too.
 */
export function proxy(request: NextRequest) {
  const labels = (request.headers.get("host") ?? "").split(":")[0]?.split(".") ?? []
  const sub = labels[0] ?? ""
  if (labels.length < 2 || !isDomainId(sub)) return NextResponse.next()
  const url = request.nextUrl.clone()
  url.pathname = `/domains/${sub}`
  return NextResponse.rewrite(url)
}

export const config = { matcher: "/" }
