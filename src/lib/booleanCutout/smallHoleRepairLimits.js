/**
 * Strict limits for automatic small-hole repair on the boolean cutter clone only.
 * Tuned for tiny accidental gaps (sub‑mm), not outer openings or long cracks.
 */
export const SMALL_HOLE_REPAIR_LIMITS = {
  /** Maximum closed loop perimeter (mm). */
  maxPerimeterMm: 6,
  /** Maximum filled hole area in the loop plane (mm²). */
  maxAreaMm2: 4,
  /** Max distance of loop vertices from best-fit plane (mm). */
  maxPlanarityErrorMm: 0.06,
  /** Maximum loop vertex count. */
  maxLoopVertices: 32,
  minLoopVertices: 3,
  /** Maximum 3D bounding-box diagonal of loop vertices (mm). */
  maxLoopBboxDiagonalMm: 2.5,
}

export function getRepairLimitsForModel(boundingBoxDiagonal) {
  const scale = Math.max(1, Math.min(boundingBoxDiagonal, 80))
  return {
    ...SMALL_HOLE_REPAIR_LIMITS,
    maxPerimeterMm: Math.min(6, scale * 0.08),
    maxAreaMm2: Math.min(4, scale * 0.002),
    maxLoopBboxDiagonalMm: Math.min(2.5, scale * 0.04),
  }
}
