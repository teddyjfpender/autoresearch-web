import { formatNumber } from "@autoresearch/ui/lib/format"

import type { TurbineChallenge } from "@/data/turbine/source"

/** What the turbine mission asks, in plain words. */
export function TurbineAbout({ challenge }: { challenge: TurbineChallenge }) {
  const blocks = [
    {
      title: "The resource",
      body: `Water falls 6 m through a 203.2 mm pipe. Across a year of seasonal flows that holds about ${formatNumber(challenge.resourceKwh ?? 0, 0)} kWh of hydraulic power. No design can make more than that; every loss in the pipe, the valve, the runner and the generator comes out of it.`,
    },
    {
      title: "What you design",
      body: "The whole machine inside the pipe: the runner's diameter and hub, one or more rows of blades (rotors, guide vanes, counter-rotating pairs), each blade as a stack of airfoil sections with its own chord, stagger, camber and thickness, and the policy that sets speed and pitch for each flow.",
    },
    {
      title: "How it is scored",
      body: "A coupled CFD model runs the design at the season's flows, and a structural model checks every blade under its loads: stress, deflection and the gap to the casing. A design that passes every screen is scored by its modeled net DC energy a year. Higher is better.",
    },
    {
      title: "What it is not, yet",
      body: `These are nominal model screens, not measured hardware. Results carry no uncertainty bound and no physical qualification. The near target is 2,500 kWh a year; the long-term one is ${formatNumber(challenge.targetKwh, 0)} kWh.`,
    },
  ]
  return (
    <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
      {blocks.map((block) => (
        <section key={block.title}>
          <h3 className="text-xl tracking-[-0.02em]">{block.title}</h3>
          <p className="mt-3 leading-relaxed text-fg-muted">{block.body}</p>
        </section>
      ))}
    </div>
  )
}
