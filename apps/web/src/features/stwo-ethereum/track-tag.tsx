import { BadgeCheck, Bug, Flag, Gauge, ShieldCheck, Tag, type LucideIcon } from "lucide-react"

import type { Label } from "@/data/stwo-ethereum/source"

/** One icon per challenge track, matching the labels a PR is filed under in the challenge repo. */
const TRACKS: Record<string, { icon: LucideIcon; name: string }> = {
  "track:performance": { icon: Gauge, name: "Performance" },
  "track:peer-validation": { icon: BadgeCheck, name: "Peer validation" },
  "track:software-bug": { icon: Bug, name: "Software bug" },
  "track:soundness": { icon: ShieldCheck, name: "Soundness" },
  reference: { icon: Flag, name: "Reference" },
}

/** A submission's GitHub label as a tag: the track's icon and name, in the label's own colour. */
export function TrackTag({ label }: { label: Label }) {
  const track = TRACKS[label.name]
  const Icon = track?.icon ?? Tag
  const color = `#${label.color}`
  return (
    <span
      title={label.description === "" ? label.name : label.description}
      className="inline-flex h-5 items-center gap-1 rounded-full border px-2 text-[0.6875rem] leading-none whitespace-nowrap text-fg-muted"
      style={{
        borderColor: `color-mix(in oklab, ${color} 45%, transparent)`,
        background: `color-mix(in oklab, ${color} 10%, transparent)`,
      }}
    >
      <Icon aria-hidden className="size-3" style={{ color }} strokeWidth={2} />
      {track?.name ?? label.name.replace(/^track:/, "")}
    </span>
  )
}

export function TrackTags({ labels }: { labels: readonly Label[] }) {
  if (labels.length === 0) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {labels.map((label) => (
        <TrackTag key={label.name} label={label} />
      ))}
    </span>
  )
}
