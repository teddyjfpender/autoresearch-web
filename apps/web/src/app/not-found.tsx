import type { Metadata } from "next"

import { Lost } from "@/features/site/lost"

export const metadata: Metadata = { title: "Not found · autoresearch.fun" }

export default function NotFound() {
  return (
    <main id="main">
      <Lost />
    </main>
  )
}
