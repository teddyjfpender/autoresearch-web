import { useState } from "react"

import type { StationProgress } from "@/lib/stack-manifest"
import { seriesOf } from "./runs-data"

/** Which series is shown and which of its runs is chosen. It starts on the newest. */
export function useRuns(progress: StationProgress) {
  const all = seriesOf(progress)
  const [shown, setShown] = useState(0)
  const [point, setPoint] = useState(Math.max(0, (progress.rounds?.length ?? 0) - 1))
  return {
    all,
    shown,
    series: all[shown] ?? progress,
    point,
    setPoint,
    show: (next: number) => {
      setShown(next)
      setPoint(Math.max(0, (all[next]?.rounds?.length ?? 0) - 1))
    },
  }
}
export type Runs = ReturnType<typeof useRuns>
