import { useEffect, useState } from "react"

import type { Race, StationProgress } from "@/lib/stack-manifest"

/** By series, then run, workload and side. */
type Samples = Readonly<Record<string, readonly (readonly (readonly number[][] | null)[])[]>>

/** Every sample of a station. They come after the station has opened, as only its marks need them. */
function useSamples(url: string | undefined) {
  const [samples, setSamples] = useState<Samples>({})
  useEffect(() => {
    if (url === undefined) return
    const leaving = new AbortController()
    fetch(url, { signal: leaving.signal })
      .then((response) => response.json() as Promise<Samples>)
      .then(setSamples)
      // Without them the chart still has every middle value and its spread.
      .catch(() => null)
    return () => {
      leaving.abort()
    }
  }, [url])
  return samples
}

/** The newest run, or the workload in the middle where there is only one run. */
const first = ({ runs, snapshot, workloads }: Race) =>
  snapshot === true ? Math.floor(workloads.length / 2) : runs.length - 1

/** Which implementation, what was measured, which run and which workload. It starts on the newest. */
export function useRace({ races = [], samples: url }: StationProgress) {
  const [shown, setShown] = useState(0)
  const [point, setPoint] = useState(() => (races[0] === undefined ? 0 : first(races[0])))
  const [workload, setWorkload] = useState<number | null>(null)
  const samples = useSamples(url)
  const race = races[shown]
  return {
    races,
    race,
    /** The chosen run, or the chosen workload of a single run. */
    point,
    setPoint,
    workload,
    setWorkload,
    samples: race === undefined ? undefined : samples[race.id],
    /** The other implementation opens on the same run and workload where it has them. */
    show: (by: string, label: string) => {
      const found = races.findIndex((item) => item.by === by && item.label === label)
      const next = found === -1 ? races.findIndex((item) => item.by === by) : found
      const to = races[next]
      if (to === undefined || race === undefined) return
      const same =
        to.runs.length === race.runs.length && to.workloads.join() === race.workloads.join()
      setShown(next)
      if (same) return
      setPoint(first(to))
      setWorkload(null)
    },
  }
}
export type RaceView = ReturnType<typeof useRace>
