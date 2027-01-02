import type { Challenge } from "@/data/schema"
import { getProofProgress, getResearchCases, getResearchReviews } from "@/data/source"
import {
  buildCandidates,
  cairoProgress,
  candidateHighlight,
  historyMilestones,
  type CairoProgress,
  type CandidateHighlight,
} from "@/lib/candidates"
import { getCommitDates, getResearchActivity } from "@/lib/github-research"

export interface ShowcaseEntry {
  challenge: Challenge
  highlight: CandidateHighlight | null
  progress: CairoProgress | null
}

/** The figures a proving challenge's showcase card needs, from its reviews and measurements. */
export async function loadShowcaseEntries(
  challenges: readonly Challenge[],
): Promise<ShowcaseEntry[]> {
  return Promise.all(
    challenges.map(async (challenge) => {
      const [reviews, measurements, proofProgress] = await Promise.all([
        getResearchReviews(challenge.slug),
        getResearchCases(challenge.slug),
        getProofProgress(challenge.slug),
      ])
      const activity = await getResearchActivity(challenge.links.repo)
      const commitDates = await getCommitDates(
        challenge.links.repo,
        reviews.map((review) => review.headSha),
      )
      const candidates = buildCandidates(
        challenge,
        reviews,
        measurements,
        activity.pulls,
        commitDates,
      )
      return {
        challenge,
        highlight: candidateHighlight(candidates, challenge.focus.family),
        progress: cairoProgress(
          candidates,
          historyMilestones(proofProgress),
          challenge.focus.family,
        ),
      }
    }),
  )
}
