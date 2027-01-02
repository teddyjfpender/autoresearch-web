import { cn } from "@autoresearch/ui/lib/cn"

import type { IbexRun } from "@/data/ibex/source"

export type GateState = "pass" | "fail" | "skip" | "pending"

export interface Gate {
  key: string
  label: string
  state: GateState
  /** Short word shown in the chip. */
  word: string
  /** Why it failed, or what it means. */
  note?: string
}

/** Strip absolute local paths from harness error text before it reaches the page. */
export function cleanError(text: string | null): string | null {
  return text === null || text === ""
    ? null
    : text.replace(/\/(?:Users|home|private|tmp)\/\S+/g, "…").trim()
}

/**
 * A run's journey through the harness, in order: formal proof, core build, paired synthesis,
 * the ledger, and post-route physical design (not yet part of the scored flow).
 */
export function gatesOf(run: IbexRun, routed: ReadonlySet<string> = new Set()): Gate[] {
  const error = cleanError(run.error)
  const proofFailed = run.status === "rejected" && run.gates.proof !== "proved"
  const proof: Gate = proofFailed
    ? { key: "proof", label: "Proof", state: "fail", word: "rejected", note: error ?? "rejected" }
    : run.gates.proof === "proved"
      ? { key: "proof", label: "Proof", state: "pass", word: "proved", note: run.proofKind ?? "" }
      : { key: "proof", label: "Proof", state: "skip", word: "not run" }
  const build: Gate =
    run.gates.build === "pass"
      ? { key: "build", label: "Core build", state: "pass", word: "builds" }
      : run.gates.build === "fail"
        ? { key: "build", label: "Core build", state: "fail", word: "failed", note: error ?? "" }
        : { key: "build", label: "Core build", state: "skip", word: "not run" }
  const synthesis: Gate =
    run.gates.synthesis === "pass"
      ? { key: "synthesis", label: "Paired synthesis", state: "pass", word: "measured" }
      : run.gates.synthesis === "fail"
        ? {
            key: "synthesis",
            label: "Paired synthesis",
            state: "fail",
            word: "failed",
            note: error ?? "",
          }
        : { key: "synthesis", label: "Paired synthesis", state: "skip", word: "not run" }
  const ledger: Gate = run.recorded
    ? { key: "ledger", label: "Ledger", state: "pass", word: "recorded" }
    : run.status.startsWith("proved-whole-core-screen")
      ? {
          key: "ledger",
          label: "Ledger",
          state: "pending",
          word: "screened",
          note: "In the v2 ledger: one paired whole-core screen against the combined leader; v2 does not rank yet.",
        }
      : run.status === "ranked-proxy"
        ? {
            key: "ledger",
            label: "Ledger",
            state: "pending",
            word: "not recorded",
            note: "Measured and eligible; not yet appended with `challenge.py record`.",
          }
        : { key: "ledger", label: "Ledger", state: "skip", word: "—" }
  const physical: Gate = routed.has(run.id)
    ? {
        key: "physical",
        label: "Physical",
        state: "pass",
        word: "routed",
        note: "Placed, routed and extracted in a matched pair that passed every timing, electrical, DRC and equivalence check (one seed, 4 ns).",
      }
    : {
        key: "physical",
        label: "Physical",
        state: "skip",
        word: "not run",
        note: "No routed result for this design.",
      }
  return [proof, build, synthesis, ledger, physical]
}

const CHIP: Record<GateState, string> = {
  pass: "border-transparent bg-accent-soft text-accent",
  fail: "border-heat/40 text-heat",
  pending: "border-line-strong border-dashed text-fg-muted",
  skip: "border-line text-fg-faint",
}

/** One gate as a small chip; the note becomes its tooltip. */
export function GateChip({ gate, className }: { gate: Gate; className?: string }) {
  return (
    <span
      title={
        gate.note === undefined || gate.note === "" ? gate.label : `${gate.label}: ${gate.note}`
      }
      className={cn(
        "inline-flex h-5 items-center justify-center rounded-full border px-2 font-mono text-[10px] whitespace-nowrap",
        CHIP[gate.state],
        className,
      )}
    >
      {gate.word}
    </span>
  )
}

/** The status of a measured design, as the board reads it. */
export function designStatus(run: IbexRun): { word: string; state: GateState } {
  if (run.status === "rejected") return { word: "rejected", state: "fail" }
  if (run.recorded) return { word: "recorded", state: "pass" }
  if (run.status.startsWith("proved-whole-core-screen"))
    return { word: "screened", state: "pending" }
  return run.status === "ranked-proxy"
    ? { word: "measured", state: "pending" }
    : { word: "proved only", state: "skip" }
}

export { comparableSet } from "@/data/ibex/source"
