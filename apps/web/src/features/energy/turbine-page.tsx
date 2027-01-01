import { Container } from "@autoresearch/ui/components/layout"
import { formatNumber } from "@autoresearch/ui/lib/format"

import { turbineRecord, type TurbineChallenge } from "@/data/turbine/source"
import { routes } from "@/lib/routes"

import { ChallengeHeader } from "../challenge/challenge-header"
import { MissionFacts } from "../challenge/mission-facts"
import { TurbineAbout } from "./turbine-about"
import { TurbineBoard } from "./turbine-board"
import { TurbineDetails } from "./turbine-details"

/** A turbine mission: the result stated as the title, then its designs drawn to specification. */
export function TurbinePage({ challenge }: { challenge: TurbineChallenge }) {
  const record = turbineRecord(challenge)
  const admitted = challenge.designs.filter((item) => item.status === "admitted").length
  const lift = record?.comparison?.improvement_percent ?? null
  const kwh = record?.annualKwh ?? null
  const nextTarget = kwh === null || kwh < 2500 ? 2500 : challenge.targetKwh
  const recordRows = (record?.design as { rows?: { blade_count: number }[] } | undefined)?.rows
  return (
    <>
      <ChallengeHeader
        slug={challenge.slug}
        program="Energy"
        status={challenge.status}
        name={challenge.name}
        lead={
          kwh === null
            ? null
            : {
                value: `${formatNumber(kwh, 0)} kWh`,
                count: { to: Math.round(kwh), decimals: 0, suffix: " kWh" },
                label:
                  lift === null
                    ? "a year"
                    : `a year, ${formatNumber(lift, 0)}% above the matched reference`,
                hint: `modeled net DC per year · reference ${formatNumber(record?.comparison?.incumbent_kwh ?? 0, 1)} kWh · water resource ${formatNumber(challenge.resourceKwh ?? 0, 0)} kWh · higher is better`,
              }
        }
        aside={
          <MissionFacts
            href={routes.challengeSection(challenge.slug, "details")}
            facts={[
              {
                label: "Record",
                value: record?.title ?? "No admitted design",
                ...(recordRows === undefined
                  ? {}
                  : {
                      hint: `${String(recordRows.length)} ${recordRows.length === 1 ? "row" : "rows"} · ${recordRows.map((row) => String(row.blade_count)).join(" + ")} blades`,
                    }),
              },
              {
                label: "Tried",
                value: `${String(challenge.designs.length)} designs`,
                hint: `${String(admitted)} admitted by the evaluator`,
              },
              {
                label: "Next target",
                value: `${formatNumber(nextTarget, 0)} kWh a year`,
                hint: `long-term ${formatNumber(challenge.targetKwh, 0)} kWh a year`,
                emphasis: true,
              },
            ]}
          />
        }
        description={challenge.summary}
      />
      <Container className="pb-24">
        <TurbineBoard
          designs={challenge.designs}
          about={<TurbineAbout challenge={challenge} />}
          details={<TurbineDetails challenge={challenge} />}
        />
      </Container>
    </>
  )
}
