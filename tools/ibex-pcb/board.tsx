import { Fragment } from "react"

/*
 * The Ibex core drawn as a circuit board, in tscircuit. One part per pipeline block, real
 * footprints, buses between the blocks routed by tscircuit's autorouter. It is an illustration:
 * the core is one die, not nine packages. What is measured (the critical path and its gates) is
 * laid over it by the site, along the traces named in CHAINS below.
 */

/** Board outline, mm. The right column and the bottom band are left free for the title and ruler. */
export const BOARD = { width: 120, height: 80 }

interface Bus {
  from: string
  to: string
  /** First pin on each side. */
  a: number
  b: number
  n: number
  /** Pin step on each side (headers count odd pins on one row). */
  da?: number
  db?: number
}

const BUSES: Bus[] = [
  { from: "J1", to: "U1", a: 2, b: 1, n: 5, da: 2 },
  { from: "U1", to: "U3", a: 9, b: 1, n: 5 },
  { from: "U2", to: "U3", a: 11, b: 9, n: 6 },
  { from: "U3", to: "U4", a: 21, b: 42, n: 5, db: -1 },
  { from: "U7", to: "U4", a: 9, b: 1, n: 4 },
  { from: "J2", to: "U7", a: 2, b: 1, n: 5, da: 2 },
  { from: "U3", to: "U5", a: 36, b: 1, n: 6 },
  { from: "U6", to: "U5", a: 12, b: 57, n: 3 },
  { from: "U6", to: "U3", a: 4, b: 58, n: 3 },
  { from: "U4", to: "U5", a: 30, b: 60, n: 3 },
]

/**
 * The hops the critical path takes, as [from pin, to pin] pairs of routed traces, in signal order.
 * Between hops the signal crosses a part (from the pin it arrived on to the pin it leaves by).
 */
export const CHAINS: Record<"reference" | "candidate", [string, string][]> = {
  // u_ibex_core.cs_registers_i.csr_addr → ALU adder → fetch address mux → instr_addr_o
  reference: [
    ["U6.4", "U3.58"],
    ["U3.1", "U1.9"],
    ["U1.1", "J1.2"],
  ],
  // u_ibex_core.id_stage_i.controller_i.instr_i → ALU adder → fetch address mux → instr_addr_o
  candidate: [
    ["U2.11", "U3.9"],
    ["U3.1", "U1.9"],
    ["U1.1", "J1.2"],
  ],
}

/** The block each part stands for, printed beside it. */
export const BLOCKS: Record<string, string> = {
  J1: "INSTR BUS",
  J2: "DATA BUS",
  U1: "FETCH",
  U2: "DECODE",
  U7: "LOAD STORE",
  U6: "CSR",
  U3: "ALU",
  U4: "MULT DIV",
  U5: "REGISTER FILE",
}

const PASSIVES: { name: string; x: number; y: number; r?: number; kind: "c" | "r" }[] = [
  { name: "C1", x: -24, y: 32, kind: "c" },
  { name: "C2", x: -24, y: -8, kind: "c" },
  { name: "C3", x: 2, y: 22, kind: "c", r: 90 },
  { name: "C4", x: -20, y: -4, kind: "c", r: 90 },
  { name: "C5", x: 2, y: -6, kind: "c", r: 90 },
  { name: "C6", x: 25, y: 22, kind: "c", r: 90 },
  { name: "C7", x: 25, y: 2, kind: "c", r: 90 },
  { name: "R1", x: -42, y: 4, kind: "r", r: 90 },
  { name: "R2", x: -42, y: 0, kind: "r", r: 90 },
  { name: "R3", x: 4, y: -24, kind: "r" },
  { name: "C8", x: -24, y: -24, kind: "c" },
]

export function Board() {
  const traces = BUSES.flatMap((bus) =>
    Array.from({ length: bus.n }, (_, i) => (
      <Fragment key={`${bus.from}-${bus.to}-${String(i)}`}>
        <trace
          from={`.${bus.from} > .pin${String(bus.a + i * (bus.da ?? 1))}`}
          to={`.${bus.to} > .pin${String(bus.b + i * (bus.db ?? 1))}`}
          thickness="0.25mm"
        />
      </Fragment>
    )),
  )
  return (
    <board width={`${String(BOARD.width)}mm`} height={`${String(BOARD.height)}mm`}>
      <pinheader
        name="J1"
        pinCount={16}
        doubleRow
        pitch="2.54mm"
        pcbX={-52}
        pcbY={22}
        pcbRotation={90}
      />
      <pinheader
        name="J2"
        pinCount={16}
        doubleRow
        pitch="2.54mm"
        pcbX={-52}
        pcbY={-10}
        pcbRotation={90}
      />
      <chip name="U1" footprint="soic16" pcbX={-34} pcbY={26} />
      <chip name="U2" footprint="soic20" pcbX={-34} pcbY={6} />
      <chip name="U7" footprint="soic16" pcbX={-34} pcbY={-14} />
      <chip name="U6" footprint="tssop20" pcbX={-10} pcbY={33} pcbRotation={90} />
      <chip name="U3" footprint="qfp64" pcbX={-10} pcbY={11} />
      <chip name="U4" footprint="qfp48" pcbX={-10} pcbY={-14} />
      <chip name="U5" footprint="bga64_p1.27_pad0.7" pcbX={14} pcbY={12} />
      {PASSIVES.map((p) => (
        <Fragment key={p.name}>
          {p.kind === "c" ? (
            <capacitor
              name={p.name}
              capacitance="100nF"
              footprint="0603"
              pcbX={p.x}
              pcbY={p.y}
              pcbRotation={p.r ?? 0}
            />
          ) : (
            <resistor
              name={p.name}
              resistance="10k"
              footprint="0603"
              pcbX={p.x}
              pcbY={p.y}
              pcbRotation={p.r ?? 0}
            />
          )}
        </Fragment>
      ))}
      <hole diameter="3.2mm" pcbX={-56} pcbY={36} />
      <hole diameter="3.2mm" pcbX={56} pcbY={36} />
      <hole diameter="3.2mm" pcbX={-56} pcbY={-36} />
      <hole diameter="3.2mm" pcbX={56} pcbY={-36} />
      {traces}
    </board>
  )
}
