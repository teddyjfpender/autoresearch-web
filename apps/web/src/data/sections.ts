import type { DomainId } from "./domains"

/** The sub-programmes an area's missions are grouped into on its page. */
export const SECTIONS: Record<DomainId, readonly { id: string; name: string; summary: string }[]> =
  {
    cryptography: [
      {
        id: "stark",
        name: "STARK acceleration",
        summary:
          "Make Stwo prove faster. One prover, raced on every backend it runs on: CUDA, Metal and CPU.",
      },
      {
        id: "bitcoin",
        name: "Bitcoin",
        summary:
          "Smaller, cheaper scripts under Bitcoin's consensus rules, at the same security, including spends that stay safe against a quantum computer.",
      },
    ],
    quantum: [
      {
        id: "chemistry",
        name: "Fault-tolerant chemistry",
        summary: "Cheaper quantum circuits for the molecules that matter, counted gate by gate.",
      },
    ],
    energy: [
      {
        id: "hydro",
        name: "Small hydro",
        summary:
          "Turbines for low-head water: more energy a year from a fixed pipe and head, checked by CFD and structural screens.",
      },
    ],
    chips: [
      {
        id: "cores",
        name: "Processor cores",
        summary:
          "Real CPU cores, made smaller and faster without changing what they compute: every candidate is proven equivalent before it is synthesised against the reference.",
      },
    ],
  }

/** What each proving group is about, as one line; the group spans several backends. */
export const GROUP_HEADLINES: Record<string, { name: string; headline: string }> = {
  Stwo: { name: "Stwo · Cairo", headline: "Prove Starknet's Cairo programs faster." },
  "RISC-V CSP": {
    name: "Stwo · RISC-V",
    headline: "Prove canonical client-side RISC-V workloads faster.",
  },
}
