/** Standard Gridfinity base grid pitch (mm). */
export const GRIDFINITY_UNIT_MM = 42

/** Tolerance around the model footprint (cutout / fit). */
export const GRIDFINITY_CLEARANCE_MM = 1

/**
 * Extra space per horizontal axis so the bin is easier to use (insert, remove, grip).
 * Applied on top of clearance — not the tightest possible fit.
 */
export const GRIDFINITY_USABILITY_BUFFER_MM = 10

/**
 * Suggested Gridfinity grid count (X × Y on the bed) for practical use.
 *
 * Uses oriented footprint X and Z (Y is height / U-height later). Each axis:
 * (dimension + clearance + usability buffer) ÷ 42 mm, rounded up.
 */
export function recommendGridfinitySize(
  dimensionsNumeric,
  {
    clearanceMm = GRIDFINITY_CLEARANCE_MM,
    usabilityBufferMm = GRIDFINITY_USABILITY_BUFFER_MM,
  } = {},
) {
  const requiredX =
    dimensionsNumeric.x + clearanceMm + usabilityBufferMm
  const requiredZ =
    dimensionsNumeric.z + clearanceMm + usabilityBufferMm

  const gridX = Math.max(1, Math.ceil(requiredX / GRIDFINITY_UNIT_MM))
  const gridY = Math.max(1, Math.ceil(requiredZ / GRIDFINITY_UNIT_MM))

  return {
    gridX,
    gridY,
    clearanceMm,
    usabilityBufferMm,
    gridUnitMm: GRIDFINITY_UNIT_MM,
    label: `${gridX} × ${gridY}`,
  }
}
