import { Container } from "@autoresearch/ui/components/layout"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import {
  getChallenge,
  getChallenges,
  getProofProgress,
  getResearchCases,
  getResearchReviews,
  getScorecards,
} from "@/data/source"
import { getCircuitChallenge, getCircuitChallenges } from "@/data/circuit/source"
import { getTurbineChallenge, getTurbineChallenges } from "@/data/turbine/source"
import { TurbinePage } from "@/features/energy/turbine-page"
import { getQsbChallenge, getQsbChallenges } from "@/data/qsb/server"
import { QsbPage } from "@/features/qsb/qsb-page"
import { getIbexChallenge, getIbexChallenges } from "@/data/ibex/source"
import { IbexPage } from "@/features/ibex/ibex-page"
import { getStwoEthereumChallenge, getStwoEthereumChallenges } from "@/data/stwo-ethereum/source"
import { StwoEthereumPage } from "@/features/stwo-ethereum/eth-page"
import { routes } from "@/lib/routes"
import { stwoEthereumShare } from "@/lib/share"
import { ChallengeBoard } from "@/features/board/challenge-board"
import { ChallengeDetails } from "@/features/board/challenge-details"
import { DiscussionPanel } from "@/features/board/discussion-panel"
import { ChallengeHero } from "@/features/challenge/challenge-hero"
import { ProgressChart } from "@/features/chart/progress-chart"
import { CircuitPage } from "@/features/circuit/circuit-page"
import { ProofTypes } from "@/features/board/proof-types"
import { buildCandidates, cairoProgress, historyMilestones } from "@/lib/candidates"
import { getCommitDates, getResearchActivity } from "@/lib/github-research"
import { getMissionProgram } from "@/lib/mission-program"
import { summarize } from "@/lib/scoring"

interface Props {
  params: Promise<{ slug: string }>
}

// Refresh GitHub research metadata while keeping candidate claims separate from ranked receipts.
export const revalidate = 300

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const [challenges, circuits, turbines] = await Promise.all([
    getChallenges(),
    getCircuitChallenges(),
    getTurbineChallenges(),
  ])
  const qsb = await getQsbChallenges()
  const ibex = await getIbexChallenges()
  const stwoEthereum = await getStwoEthereumChallenges()
  return [...challenges, ...circuits, ...qsb, ...turbines, ...ibex, ...stwoEthereum].map(
    (challenge) => ({
      slug: challenge.slug,
    }),
  )
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const ethereum = await getStwoEthereumChallenge(slug)
  if (ethereum)
    return {
      title: ethereum.name,
      description: ethereum.summary,
      ...stwoEthereumShare(ethereum, routes.challenge(slug)),
    }
  const challenge =
    (await getChallenge(slug)) ??
    (await getCircuitChallenge(slug)) ??
    (await getTurbineChallenge(slug)) ??
    (await getQsbChallenge(slug)) ??
    (await getIbexChallenge(slug))
  return challenge ? { title: challenge.name, description: challenge.summary } : {}
}

export default async function ChallengePage({ params }: Props) {
  const { slug } = await params
  const circuit = await getCircuitChallenge(slug)
  if (circuit) return <CircuitPage challenge={circuit} />
  const turbine = await getTurbineChallenge(slug)
  if (turbine) return <TurbinePage challenge={turbine} />
  const qsb = await getQsbChallenge(slug)
  if (qsb) return <QsbPage challenge={qsb} />
  const ibex = await getIbexChallenge(slug)
  if (ibex) return <IbexPage challenge={ibex} />
  const stwoEthereum = await getStwoEthereumChallenge(slug)
  if (stwoEthereum) return <StwoEthereumPage challenge={stwoEthereum} />
  const [challenge, scorecards, reviews, measurements, proofProgress] = await Promise.all([
    getChallenge(slug),
    getScorecards(slug),
    getResearchReviews(slug),
    getResearchCases(slug),
    getProofProgress(slug),
  ])
  if (!challenge) notFound()
  const activity = await getResearchActivity(challenge.links.repo)
  const summary = summarize(challenge, scorecards)
  const commitDates = await getCommitDates(
    challenge.links.repo,
    reviews.map((review) => review.headSha),
  )
  const candidates = buildCandidates(challenge, reviews, measurements, activity.pulls, commitDates)
  const history = historyMilestones(proofProgress)

  return (
    <>
      <ChallengeHero
        challenge={challenge}
        program={await getMissionProgram(challenge.slug)}
        summary={summary}
        candidates={candidates}
        progress={cairoProgress(candidates, history, challenge.focus.family)}
      />
      <Container className="pb-24">
        <ChallengeBoard
          candidates={candidates}
          families={challenge.families}
          tracks={challenge.tracks}
          baselineDate={challenge.contract.baselineMeasuredAt}
          history={history}
          historyBucket={challenge.focus.family}
          cases={challenge.cases.map((testCase) => ({
            id: testCase.id,
            family: testCase.family,
            seconds: testCase.baseline.proofTimeS,
          }))}
          proofs={<ProofTypes challenge={challenge} />}
          rankedChart={
            summary.ranked > 0 ? (
              <ProgressChart
                scored={summary.scored}
                minImprovement={challenge.contract.minImprovement}
                baselineDate={challenge.contract.baselineMeasuredAt}
              />
            ) : null
          }
          discussionCount={activity.discussions?.length ?? null}
          discussion={
            <DiscussionPanel
              activity={activity}
              discussionsUrl={challenge.links.discussions}
              pullsUrl={`${challenge.links.repo}/pulls`}
            />
          }
          details={<ChallengeDetails challenge={challenge} />}
        />
      </Container>
    </>
  )
}
