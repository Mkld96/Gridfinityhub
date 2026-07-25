/** Visual-only constants approximating standard Gridfinity bin proportions (mm). */
export const PREVIEW_WALL_THICKNESS_MM = 1.2
export const PREVIEW_BASE_HEIGHT_MM = 7
export const PREVIEW_LIP_HEIGHT_MM = 4
export const PREVIEW_CORNER_RADIUS_MM = 3.5
export const PREVIEW_LIP_OVERHANG_MM = 0.8

/** MVP preview wall height = fraction of oriented object height. */
export const PREVIEW_WALL_HEIGHT_RATIO = 0.5
export const PREVIEW_WALL_HEIGHT_MIN_MM = 8
export const PREVIEW_WALL_HEIGHT_MAX_MM = 70
export const PREVIEW_WALL_HEIGHT_ABSOLUTE_MAX_MM = 120

export function computePreviewWallHeightMm(objectHeightMm) {
  return clampPreviewWallHeightMm(
    objectHeightMm * PREVIEW_WALL_HEIGHT_RATIO,
    objectHeightMm,
  )
}

export function getPreviewWallHeightLimits(objectHeightMm) {
  const maxMm = Math.min(
    PREVIEW_WALL_HEIGHT_ABSOLUTE_MAX_MM,
    Math.max(PREVIEW_WALL_HEIGHT_MAX_MM, objectHeightMm * 1.25),
  )

  return {
    minMm: PREVIEW_WALL_HEIGHT_MIN_MM,
    maxMm,
  }
}

export function clampPreviewWallHeightMm(value, objectHeightMm) {
  const { minMm, maxMm } = getPreviewWallHeightLimits(
    sanitizeObjectHeight(objectHeightMm),
  )
  const parsed = Number.parseFloat(String(value))

  if (!Number.isFinite(parsed)) {
    return minMm
  }

  return Math.min(maxMm, Math.max(minMm, parsed))
}

function sanitizeObjectHeight(objectHeightMm) {
  if (
    typeof objectHeightMm !== 'number' ||
    !Number.isFinite(objectHeightMm) ||
    objectHeightMm < 0
  ) {
    return 0
  }
  return objectHeightMm
}

export function computePreviewLayoutFromWallHeight(wallHeightMm) {
  const baseHeightMm = PREVIEW_BASE_HEIGHT_MM
  const lipHeightMm = PREVIEW_LIP_HEIGHT_MM
  const heightMm = baseHeightMm + wallHeightMm + lipHeightMm

  return { baseHeightMm, wallHeightMm, lipHeightMm, heightMm }
}
