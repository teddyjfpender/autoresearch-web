import type { ReactNode } from "react"

import type { DomainId } from "@/data/domains"
import "@/features/iso/iso.css"
import { fitProjection, type Point3, type Projection } from "@/features/iso/iso-kit"

import {
  CHIPS_BOUNDS,
  CRYPTO_BOUNDS,
  ENERGY_BOUNDS,
  QUANTUM_BOUNDS,
  chips,
  cryptography,
  energy,
  quantum,
} from "./iso-objects"

/*
 * Precise isometric figures for the four areas, drawn with the Anatomy kit (src/features/iso):
 * solid parts painted back to front with four-tone shading from the site tokens and one accent
 * detail each. Static and server-rendered; a hover lifts the subject a little, except under
 * reduced motion.
 */

const VIEW_W = 400
const VIEW_H = 300
const AZIMUTH = 40

interface Figure {
  title: string
  bounds: Point3[]
  draw: (P: Projection) => ReactNode
}

const FIGURES: Record<DomainId, Figure> = {
  cryptography: {
    title:
      "A prover card on a bench beside a stack of proof plates, each half the size of the last",
    bounds: CRYPTO_BOUNDS,
    draw: cryptography,
  },
  quantum: {
    title: "A ball-and-stick model of the FeMoco cluster, Fe7MoS9C, on a lab plinth",
    bounds: QUANTUM_BOUNDS,
    draw: quantum,
  },
  energy: {
    title: "A two-stage turbine rotor on an assembly stand",
    bounds: ENERGY_BOUNDS,
    draw: energy,
  },
  chips: {
    title: "A die with a grid of cores sitting in a test socket",
    bounds: CHIPS_BOUNDS,
    draw: chips,
  },
}

const fit = (bounds: Point3[], pad = 18) =>
  fitProjection(bounds, VIEW_W, VIEW_H, { pad, azimuth: AZIMUTH })

const PROJECTIONS = Object.fromEntries(
  Object.entries(FIGURES).map(([id, figure]) => [id, fit(figure.bounds)]),
) as Record<DomainId, Projection>

function Frame({
  title,
  className,
  children,
}: {
  title: string
  className?: string | undefined
  children: ReactNode
}) {
  return (
    <svg
      viewBox={`0 0 ${String(VIEW_W)} ${String(VIEW_H)}`}
      className={`iso-fig ${className ?? ""}`}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  )
}

export function AreaIllustration({
  area,
  className,
}: {
  area: DomainId
  className?: string | undefined
}) {
  const figure = FIGURES[area]
  return (
    <Frame title={figure.title} className={className}>
      {figure.draw(PROJECTIONS[area])}
    </Frame>
  )
}
