import { fileName } from "@/features/proofs/claim"
import { formulasOf, withMaths } from "@/features/proofs/maths"

/** The formulas of each claim have a file of their own, made with the site. Any other name is not there. */
export const dynamic = "force-static"
export const dynamicParams = false

export const generateStaticParams = () => withMaths.map((id) => ({ claim: fileName(id) }))

export async function GET(_: Request, { params }: RouteContext<"/starknet/proofs/maths/[claim]">) {
  const { claim } = await params
  const id = withMaths.find((other) => fileName(other) === claim)
  return id === undefined ? new Response(null, { status: 404 }) : Response.json(formulasOf(id))
}
