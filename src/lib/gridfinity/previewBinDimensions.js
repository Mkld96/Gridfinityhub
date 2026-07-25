import { GRIDFINITY_UNIT_MM } from './recommendGridSize.js'
import {
  clampPreviewWallHeightMm,
  computePreviewLayoutFromWallHeight,
  computePreviewWallHeightMm,
  PREVIEW_BASE_HEIGHT_MM,
} from './previewBinLayout.js'
import {
  clampPreviewObjectRecessMm,
  computeSuggestedObjectRecessMm,
  getPreviewObjectRecessLimits,
} from './previewObjectRecess.js'
import {
  clampPreviewClearanceMm,
  computeSuggestedPreviewClearanceMm,
} from './previewClearance.js'

export const DEFAULT_FINGER_CLEARANCE_MM = 10

/**
 * Preview footprint from recommended grid; wall height from user or suggested default.
 */
export function computePreviewBinSpec(
  dimensionsNumeric,
  recommendation,
  {
    previewClearanceMm,
    previewWallHeightMm,
    previewObjectRecessMm,
  } = {},
) {
  const gridX = recommendation.gridX
  const gridY = recommendation.gridY
  const widthMm = gridX * GRIDFINITY_UNIT_MM
  const depthMm = gridY * GRIDFINITY_UNIT_MM
  const objectHeightMm = dimensionsNumeric.y

  const suggestedWallHeightMm = computePreviewWallHeightMm(objectHeightMm)
  const wallHeightMm = clampPreviewWallHeightMm(
    previewWallHeightMm ?? suggestedWallHeightMm,
    objectHeightMm,
  )
  const layout = computePreviewLayoutFromWallHeight(wallHeightMm)
  const binTopY = PREVIEW_BASE_HEIGHT_MM + wallHeightMm
  const binFloorY = PREVIEW_BASE_HEIGHT_MM
  const suggestedObjectRecessMm = computeSuggestedObjectRecessMm(
    objectHeightMm,
    binTopY,
    binFloorY,
  )
  const { minMm: objectRecessMinMm, maxMm: objectRecessMaxMm } =
    getPreviewObjectRecessLimits(objectHeightMm, binTopY, binFloorY)
  const objectRecessMm = clampPreviewObjectRecessMm(
    previewObjectRecessMm ?? suggestedObjectRecessMm,
    objectHeightMm,
    binTopY,
    binFloorY,
  )
  const suggestedPreviewClearanceMm = computeSuggestedPreviewClearanceMm()
  const previewClearanceMmResolved = clampPreviewClearanceMm(
    previewClearanceMm ?? suggestedPreviewClearanceMm,
  )

  return {
    gridX,
    gridY,
    widthMm,
    depthMm,
    suggestedPreviewClearanceMm,
    previewClearanceMm: previewClearanceMmResolved,
    suggestedWallHeightMm,
    suggestedObjectRecessMm,
    objectRecessMm,
    objectRecessMinMm,
    objectRecessMaxMm,
    ...layout,
  }
}
