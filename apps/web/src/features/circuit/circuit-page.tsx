import type { CircuitChallenge } from "@/data/circuit/schema"
import { getResearchActivity } from "@/lib/github-research"
import { getMissionProgram } from "@/lib/mission-program"

import { DiscussionPanel } from "../board/discussion-panel"
import { CircuitDetails } from "./circuit-details"
import { CircuitView } from "./circuit-view"

/** A circuit challenge: one route, every track rendered and switched in place. */
export async function CircuitPage({ challenge }: { challenge: CircuitChallenge }) {
  const [activity, program] = await Promise.all([
    getResearchActivity(challenge.links.repo),
    getMissionProgram(challenge.slug),
  ])
  const panels = Object.fromEntries(
    challenge.tracks.map((track) => [
      track.id,
      {
        details: <CircuitDetails challenge={challenge} track={track} />,
      },
    ]),
  )
  return (
    <CircuitView
      challenge={challenge}
      program={program}
      panels={panels}
      discussionCount={activity.discussions?.length ?? null}
      discussion={
        <DiscussionPanel
          activity={activity}
          discussionsUrl={challenge.links.discussions}
          pullsUrl={`${challenge.links.repo}/pulls`}
        />
      }
    />
  )
}
