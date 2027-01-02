"use client"

import { useTheme } from "@autoresearch/ui/hooks/use-theme"
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import { MapConsole, type StationSlot } from "@/features/console/console"
import { Jump } from "@/features/console/jump"
import { stationOf, stopOn, trackOf } from "@/features/console/map-spec"
import { StationFrame } from "@/features/console/station-frame"
import { useBase } from "@/features/console/use-base"

import { lineStyle } from "@/features/console/line"
import {
  claimPrompt,
  diagramOf,
  drawingOf,
  fragmentOf,
  plainName,
  readingOf,
  readPlace,
  tourFragment,
} from "./claim"
import { ClaimGuide, CourseSteps, type Walk } from "./claim-guide"
import { ClaimReading } from "./claim-reading"
import { opened, placeIn } from "./course"
import { linkNames, statementEnd } from "./lean"
import { Contents, Help } from "./proof-dialogs"
import type { ProofMap } from "./proof-map"
import type { Readings } from "./reading"
import { closeViewer, proofViewer, travel, turnTo } from "./viewer"

function subscribeAddress(onChange: () => void) {
  window.addEventListener("popstate", onChange)
  window.addEventListener("hashchange", onChange)
  return () => {
    window.removeEventListener("popstate", onChange)
    window.removeEventListener("hashchange", onChange)
  }
}
const useFragment = () =>
  useSyncExternalStore(
    subscribeAddress,
    () => window.location.hash,
    () => "",
  )
const useViewerState = () =>
  useSyncExternalStore(
    (onChange) => proofViewer().subscribe(onChange),
    () => proofViewer().state(),
    () => "waiting" as const,
  )

const warm = () => {
  proofViewer().load()
}

interface Proofs {
  proofs: ProofMap
  teaching: Readings
}
/** What the two maps of names share: a label for anything in the atlas. */
const labeller =
  ({ claims, labels }: ProofMap) =>
  (id: string) =>
    claims[id]?.label ?? labels[id] ?? plainName(id)

/** The proof map, and the course through it. Each claim opens to be read, in the frame every map shares. */
export function ProofConsole({ proofs, teaching }: Proofs) {
  const { map } = proofs
  const { course } = teaching
  const base = useBase("starknet")
  const shelfRef = useRef<HTMLDivElement>(null)
  const theme = useTheme()
  const labelOf = labeller(proofs)
  const [dialog, setDialog] = useState<{ part?: string } | "help" | null>(null)
  /** Claims that were reached by following a name, each with the place it was followed from. */
  const [followed, setFollowed] = useState<Readonly<Record<string, CameFrom>>>({})
  const stored = useSyncExternalStore(opened.subscribe, opened.get, () => "")
  const seen = useMemo(
    () => new Set(opened.listOf(stored).filter((id) => placeIn(course, id).part !== null)),
    [stored, course],
  )
  const last = [...seen].at(-1)
  const fragment = useFragment()
  useLayoutEffect(() => {
    if (shelfRef.current !== null) proofViewer().shelve(shelfRef.current)
    return closeViewer
  }, [])
  useEffect(() => {
    proofViewer().matchTheme()
  }, [theme])
  useEffect(() => {
    if (readPlace(window.location.hash) === null) delete document.documentElement.dataset["opening"]
  }, [])
  // A claim opened at random is no reason to take the beginning away.
  const isStarted = seen.has(map.start)
  const start = isStarted ? (last ?? map.start) : map.start
  const here = last === undefined ? null : placeIn(course, last).part
  const linkTo = (id: string, words: string) => (
    <a
      href={fragmentOf(id)}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return
        event.preventDefault()
        travel(fragmentOf(id))
      }}
    >
      {words}
    </a>
  )
  return (
    <>
      <MapConsole
        map={map}
        initial={null}
        pathOf={(id) => `${base}/proofs${id === null ? "" : fragmentOf(id)}`}
        nameOf={labelOf}
        read={({ hash }) => readPlace(hash)?.id ?? null}
        // The viewer's own map, as older addresses have it, is the map on this page.
        moved={({ hash }) => {
          const place = readPlace(hash)
          return place?.overview === true ? place.id : null
        }}
        mark={start}
        seen={seen}
        legend={course.parts.map(({ id, short, title, claims }, index) => (
          <button
            key={id}
            type="button"
            className="part-key"
            title={title}
            aria-haspopup="dialog"
            aria-current={here?.id === id ? "true" : undefined}
            data-done={claims.every((claim) => seen.has(claim)) ? "" : undefined}
            style={lineStyle(trackOf(map, claims[0] ?? "")?.color)}
            onClick={() => {
              setDialog({ part: id })
            }}
          >
            <i>{String(index + 1)}</i>
            {short}
          </button>
        ))}
        caption={
          <>
            <span>
              {isStarted ? (
                `You have opened ${String(seen.size)} of ${String(course.parts.flatMap(({ claims }) => claims).length)} claims. They are filled in on the map.`
              ) : (
                <>
                  <span className="max-[700px]:hidden">
                    New to Lean? Begin with one short proof. Or open any claim.
                  </span>
                  <span className="min-[700px]:hidden">
                    New to Lean? Begin with one short proof. Or touch a stop to see its name.
                  </span>
                </>
              )}
              {isStarted || last === undefined ? null : (
                <> {linkTo(last, `Back to ${labelOf(last)}`)}</>
              )}
            </span>
            {linkTo(start, `${isStarted ? "Continue" : "Start here"}: ${labelOf(start)} →`)}
          </>
        }
        tools={
          <>
            <button
              type="button"
              onClick={() => {
                setDialog({})
              }}
            >
              Contents
            </button>
            <button
              type="button"
              title="Search every name in the atlas"
              onPointerEnter={warm}
              onFocus={warm}
              onClick={() => {
                proofViewer().press("search")
              }}
            >
              Find
            </button>
            <button
              type="button"
              onClick={() => {
                setDialog("help")
              }}
            >
              Help
            </button>
          </>
        }
        station={(slot) => (
          <ClaimStation
            {...slot}
            proofs={proofs}
            teaching={teaching}
            cameFrom={followed[slot.id]}
            onFollow={(to) => {
              setFollowed({
                ...followed,
                [to]: { id: slot.id, href: window.location.hash },
              })
              slot.open(to)
            }}
            onOpen={(to) => {
              setFollowed({})
              slot.open(to)
            }}
            onContents={() => {
              setDialog({})
            }}
          />
        )}
        layer={<div ref={shelfRef} className="claim-shelf" />}
      />
      {dialog !== null && dialog !== "help" ? (
        <Contents
          course={course}
          tours={proofs.tours}
          labelOf={labelOf}
          at={readPlace(fragment)?.id ?? last}
          part={dialog.part}
          onOpen={(id) => {
            travel(fragmentOf(id))
          }}
          onClose={() => {
            setDialog(null)
          }}
        />
      ) : null}
      {dialog === "help" ? (
        <Help
          onClose={() => {
            setDialog(null)
          }}
        />
      ) : null}
    </>
  )
}

/** The place where a name was followed, which can be a step of a tour. */
interface CameFrom {
  id: string
  href: string
}

/** One claim: its proof to read, or what the proof rests on, with the words for it at the side. */
function ClaimStation({
  id,
  stop,
  here,
  landed,
  back,
  open,
  proofs,
  teaching: { course, readings },
  cameFrom,
  onFollow,
  onOpen,
  onContents,
}: StationSlot &
  Proofs & {
    cameFrom: CameFrom | undefined
    onFollow: (id: string) => void
    /** Opens a claim by a way other than a name, so there is nothing to go back to. */
    onOpen: (id: string) => void
    onContents: () => void
  }) {
  const { map, claims, tours } = proofs
  const state = useViewerState()
  const fragment = useFragment()
  /** What the address said while it named this claim. A claim being covered keeps its own. */
  const [at, setAt] = useState(fragment)
  if (here && at !== fragment && readPlace(fragment)?.id === id) setAt(fragment)
  /** Where a claim that is not on the map was reached from. */
  const [from] = useState(stop)
  const place = readPlace(at)
  const isReading = place?.reading !== false
  const isOnMap = stationOf(map, id) !== null

  useLayoutEffect(() => {
    delete document.documentElement.dataset["opening"]
  }, [])
  useEffect(() => {
    // Only the whole atlas knows a declaration that is not on the map.
    if (here && !isOnMap) warm()
  }, [here, isOnMap])
  useEffect(() => {
    // Counting it changes the words under the map, which are still in view until this has landed.
    if (here && landed && isReading && placeIn(course, id).part !== null) opened.add(id)
  }, [here, landed, isReading, id, course])
  // An address can name a declaration that has since gone.
  const claim = claims[id] ?? (state === "loaded" ? proofViewer().claim(id) : undefined)
  const isMissing = here && landed && state === "loaded" && claim === undefined
  useEffect(() => {
    if (isMissing) back()
  }, [isMissing, back])

  const { name, color } = stopOn(map, id)
  const labelOf = labeller(proofs)
  const reading = readings[id]
  const helper = useMemo(() => {
    const node = state === "loaded" && reading === undefined ? proofViewer().node(id) : undefined
    if (node === undefined) return
    const known = [...node.body, ...node.type].flatMap((use) => proofViewer().node(use) ?? [])
    return {
      code: linkNames(
        node.source ?? node.signature,
        known,
        node.source === undefined ? node.name.split(".").slice(0, -1).join(".") : "",
        node.source !== undefined,
      ),
      isPublic: node.source !== undefined,
      start: node.start,
      // Only a claim has a proof to set apart from what it says.
      isDefinition: node.kind !== "theorem",
      statement:
        node.kind === "theorem" && node.source !== undefined ? statementEnd(node.source) : Infinity,
      url: node.url,
      place: `${node.module.split(".").at(-1) ?? node.module}.lean`,
    }
  }, [id, reading, state])
  const text = reading ?? helper
  const last = (text?.start ?? 0) + (text?.code.text.split("\n").length ?? 1) - 1

  const tour = place?.tour == null ? undefined : tours[place.tour]
  const step = place?.step ?? 0
  /** Another step of the same tour, shown the way this one is. */
  const stepAt = (index: number) => {
    const to = tour?.steps[index]
    if (to === undefined || place?.tour == null) return
    const href = tourFragment(place.tour, index, to)
    return { name: labelOf(to), href: isReading ? readingOf(href) : href }
  }
  const walk: Walk | undefined =
    tour === undefined
      ? undefined
      : {
          why: isReading ? tour.whys[step] : undefined,
          isLast: step === tour.steps.length - 1,
          before: stepAt(step - 1),
          after: stepAt(step + 1),
        }
  /** On a tour or a planned route, which both the proof and the diagram keep to. */
  const isWalking = tour !== undefined || place?.to != null
  const { part } = placeIn(course, id)
  let role: ReactNode = [trackOf(map, id)?.name, claim?.kind]
    .filter((item) => item !== undefined)
    .join(" · ")
  if (tour !== undefined)
    role = `${tour.title} · ${String(step + 1)} of ${String(tour.steps.length)}`
  else if (place?.to != null) role = `Planned route to ${labelOf(place.to)}`
  else if (part !== null)
    role = (
      <button type="button" aria-haspopup="dialog" onClick={onContents}>
        Part {String(part.number)} of {String(course.parts.length)} · {part.title}
      </button>
    )
  else if (isOnMap) role = `Further reading · ${trackOf(map, id)?.name ?? ""}`
  return (
    <StationFrame
      id={id}
      name={isOnMap ? name : labelOf(id)}
      role={role}
      color={isOnMap ? color : trackOf(map, from)?.color}
      interchange={false}
      next={null}
      here={here}
      onBack={back}
      onOpen={open}
      main={
        <>
          <div className="claim-tabs">
            <div role="group" aria-label="Show">
              <button
                type="button"
                aria-pressed={isReading}
                onClick={() => {
                  if (!isReading) turnTo(isWalking ? readingOf(at) : fragmentOf(id))
                }}
              >
                Read
              </button>
              <button
                type="button"
                aria-pressed={!isReading}
                onPointerEnter={warm}
                onFocus={warm}
                onClick={() => {
                  if (isReading) turnTo(isWalking ? drawingOf(at) : diagramOf(id))
                }}
              >
                Diagram
              </button>
            </div>
            <p>
              {claim?.project}
              {text === undefined || text.isPublic
                ? null
                : ` · Its ${"isDefinition" in text && text.isDefinition ? "source" : "proof"} is not public yet.`}
              {text?.url === undefined ? null : (
                <>
                  {" · "}
                  <a href={text.url} target="_blank" rel="noopener noreferrer">
                    {text.place}, {last === text.start ? "line" : "lines"} {String(text.start)}
                    {last === text.start ? "" : ` to ${String(last)}`} ↗
                  </a>
                </>
              )}
            </p>
          </div>
          {!isReading ? (
            <ClaimDiagram id={id} here={here} landed={landed} state={state} />
          ) : text === undefined ? (
            <p className="claim-wait" role={state === "failed" ? "alert" : "status"}>
              {state === "failed"
                ? "The proof data is not available right now. Try again later."
                : "Loading the source…"}
            </p>
          ) : (
            <ClaimReading
              id={id}
              reading={text}
              next={placeIn(course, id).after}
              labelOf={labelOf}
              saysOf={(other) => readings[other]?.guide.says}
              isOnMap={(other) => stationOf(map, other) !== null}
              onOpen={onFollow}
            />
          )}
        </>
      }
      aside={
        <>
          <ClaimGuide
            id={id}
            reading={reading}
            doc={claim?.text}
            course={course}
            tours={tours}
            labelOf={labelOf}
            cameFrom={cameFrom?.id}
            walk={walk}
            onBack={() => {
              if (cameFrom !== undefined) travel(cameFrom.href)
            }}
            onOpen={onOpen}
          />
          <CourseSteps
            id={id}
            course={course}
            labelOf={labelOf}
            from={cameFrom?.id ?? from}
            walk={walk}
            isRoute={place?.to != null}
            prompt={claim === undefined ? "" : claimPrompt(id, claim)}
            onOpen={onOpen}
            onTravel={travel}
          />
        </>
      }
    />
  )
}

/** What the claim's proof rests on, in the atlas's own viewer. Nothing loads for it until it is asked for. */
function ClaimDiagram({
  id,
  here,
  landed,
  state,
}: {
  id: string
  here: boolean
  landed: boolean
  state: ReturnType<typeof useViewerState>
}) {
  const slotRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const slot = slotRef.current
    if (slot === null) return
    if (here) proofViewer().enter(slot)
    else if (readPlace(window.location.hash)?.reading === true) proofViewer().rest(slot)
  }, [here])
  useEffect(() => {
    if (here) proofViewer().follow()
    else proofViewer().pause()
  }, [here])
  useEffect(() => {
    if (here && landed) proofViewer().landed()
  }, [here, landed])
  useLayoutEffect(() => {
    const slot = slotRef.current
    return () => {
      if (slot !== null) proofViewer().leave(slot)
    }
  }, [])
  return (
    <div className="claim-diagram">
      <div ref={slotRef} className="claim-slot" data-claim={id} />
      <p className="claim-wait" role={state === "failed" ? "alert" : "status"}>
        {state === "failed"
          ? "The proof data is not available right now. Try again later."
          : "Loading the diagram…"}
      </p>
    </div>
  )
}

/** The site's search, with every claim on the map and a way on to the rest of the atlas. */
export function ProofJump({ map }: { map: ProofMap["map"] }) {
  return (
    <Jump
      site="starknet"
      inPlace
      placeholder="Find a claim on the map, or a page…"
      destinations={map.manifest.tracks.flatMap(({ name: group, steps }) =>
        steps.map((id) => ({
          name: map.manifest.nodes[id]?.[0] ?? id,
          url: `/proofs${fragmentOf(id)}`,
          group,
        })),
      )}
      action={{
        label: "Search every name in the atlas",
        run: () => {
          proofViewer().press("search")
        },
      }}
    />
  )
}
