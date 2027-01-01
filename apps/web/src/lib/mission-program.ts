import { getCircuitChallenges } from "@/data/circuit/source"
import { DOMAIN_OF, DOMAINS } from "@/data/domains"

/** The name of the area a mission belongs to, e.g. "Quantum". */
export async function getMissionProgram(slug: string): Promise<string> {
  const circuits = await getCircuitChallenges()
  const domain = circuits.some((item) => item.slug === slug) ? DOMAIN_OF.circuit : DOMAIN_OF.proof
  return DOMAINS.find((item) => item.id === domain)?.name ?? ""
}
