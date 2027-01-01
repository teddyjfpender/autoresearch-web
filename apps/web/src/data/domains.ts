/** The research areas the site is organised by. Each one is served on its own subdomain. */
export const DOMAINS = [
  {
    id: "cryptography",
    name: "Cryptography",
    tagline: "Faster provers, safer spends.",
    /** Two lines at most: the home page shows it beside the hero. */
    blurb:
      "Proofs let a system trust work it didn't do. We make them cheaper to produce, on any hardware.",
    summary:
      "Zero-knowledge proving and on-chain cryptography: proof time on pinned hardware, and the cost of quantum-safe Bitcoin spends.",
    story:
      "Proofs are how a system trusts work it didn't do itself. We race to make them cheaper to produce, on every kind of hardware they run on, and to make Bitcoin spends that stay safe against a quantum computer.",
  },
  {
    id: "quantum",
    name: "Quantum",
    tagline: "Cheaper fault-tolerant circuits.",
    /** Two lines at most: the home page shows it beside the hero. */
    blurb:
      "Useful quantum computers will likely start with chemistry. We cut the gates it takes to study FeMoco.",
    summary:
      "Fault-tolerant quantum algorithms for chemistry: Toffoli count times logical qubits, checked by a trusted evaluator.",
    story:
      "A useful quantum computer will probably earn its keep on chemistry first. We count the gates it would need to study FeMoco, the cluster bacteria use to fix nitrogen from the air, and try to need fewer of them.",
  },
  {
    id: "energy",
    name: "Energy",
    tagline: "More power per part.",
    /** Two lines at most: the home page shows it beside the hero. */
    blurb: "Small gains in a blade add up across a fleet. We start with one small water turbine.",
    summary:
      "Energy hardware, starting with a small axial water turbine: modeled net energy a year, scored by CFD and structural screens.",
    story:
      "Turbines turn falling water, heat and wind into power, and small gains in a blade add up across a fleet. The first mission asks how much energy a year one small water turbine can make from a fixed pipe and head.",
  },
  {
    id: "chips",
    name: "Chips",
    tagline: "Smaller, faster silicon.",
    /** Two lines at most: the home page shows it beside the hero. */
    blurb:
      "A better core does the same work with less silicon. We make them smaller and faster without changing what they compute.",
    summary:
      "Processor cores made smaller and faster, each one proven equivalent before it is measured.",
    story:
      "Every chip spends area and time on its cores. We look for versions that take less of both, and check that each one still computes exactly what the original did before its numbers count.",
  },
] as const

export type Domain = (typeof DOMAINS)[number]
export type DomainId = Domain["id"]

export const isDomainId = (value: string): value is DomainId =>
  DOMAINS.some((domain) => domain.id === value)

/** Which area each kind of challenge belongs to. */
export const DOMAIN_OF = {
  proof: "cryptography",
  circuit: "quantum",
  turbine: "energy",
  qsb: "cryptography",
  ibex: "chips",
  stwoEthereum: "cryptography",
} as const satisfies Record<string, DomainId>
