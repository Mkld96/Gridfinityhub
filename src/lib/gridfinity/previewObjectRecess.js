/** Fraction of oriented object height recessed below the bin top opening (MVP default). */
export const PREVIEW_OBJECT_RECESS_RATIO = 0.5

export function getPreviewObjectRecessLimits(
  objectHeightMm,
  binTopY,
  binFloorY,
) {
  const cavityDepthMm = Math.max(0, binTopY - binFloorY)
  const maxMm = Math.min(objectHeightMm, cavityDepthMm)

  return {
    minMm: 0,
    maxMm,
  }
}

export function clampPreviewObjectRecessMm(
  value,
  objectHeightMm,
  binTopY,
  binFloorY,
) {
  const { minMm, maxMm } = getPreviewObjectRecessLimits(
    objectHeightMm,
    binTopY,
    binFloorY,
  )
  const parsed = Number.parseFloat(String(value))

  if (Number.isNaN(parsed)) {
    return Math.min(maxMm, objectHeightMm * PREVIEW_OBJECT_RECESS_RATIO)
  }

  return Math.min(maxMm, Math.max(minMm, parsed))
}

export function computeSuggestedObjectRecessMm(
  objectHeightMm,
  binTopY,
  binFloorY,
) {
  return clampPreviewObjectRecessMm(
    objectHeightMm * PREVIEW_OBJECT_RECESS_RATIO,
    objectHeightMm,
    binTopY,
    binFloorY,
  )
}
