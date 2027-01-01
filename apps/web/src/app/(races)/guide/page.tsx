import type { Metadata } from "next"

import { getSite } from "@/data/source"
import { Faq } from "@/features/faq/faq"
import { StepsSection } from "@/features/how/steps-section"
import { Participate } from "@/features/participate/participate"

export const metadata: Metadata = {
  title: "How it works",
  description: "How a result is judged, how to take part, and common questions.",
}

/** How the site works, how to take part, and the FAQ: the reading that used to sit on the home page. */
export default async function GuidePage() {
  const site = await getSite()
  return (
    // The first section starts under the header, so it needs no rule above it.
    <div className="pt-12 [&>section:first-child]:border-t-0">
      <StepsSection
        id="how"
        index="01"
        eyebrow="How it works"
        heading={
          <>
            One contract. One judge. <em className="font-display font-normal">No</em>{" "}
            self-reporting.
          </>
        }
        steps={site.howItWorks}
      />
      <Participate index="02" steps={site.participate} />
      <Faq index="03" items={site.faq} />
    </div>
  )
}
