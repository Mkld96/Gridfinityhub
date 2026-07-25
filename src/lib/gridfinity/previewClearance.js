/** Suggested horizontal gap between object and cutout walls in preview (mm). */
export const PREVIEW_CLEARANCE_SUGGESTED_MM = 1.5

export const PREVIEW_CLEARANCE_MIN_MM = 0
export const PREVIEW_CLEARANCE_MAX_MM = 12

export function getPreviewClearanceLimits() {
  return {
    minMm: PREVIEW_CLEARANCE_MIN_MM,
    maxMm: PREVIEW_CLEARANCE_MAX_MM,
  }
}

export function clampPreviewClearanceMm(value) {
  const { minMm, maxMm } = getPreviewClearanceLimits()
  const parsed = Number.parseFloat(String(value))

  if (Number.isNaN(parsed)) {
    return PREVIEW_CLEARANCE_SUGGESTED_MM
  }

  return Math.min(maxMm, Math.max(minMm, parsed))
}

export function computeSuggestedPreviewClearanceMm() {
  return PREVIEW_CLEARANCE_SUGGESTED_MM
}
