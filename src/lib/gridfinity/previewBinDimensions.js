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
import { clampGridCellCount } from './gridCellCount.js'

export const DEFAULT_FINGER_CLEARANCE_MM = 10

/**
 * Preview footprint from user-selected grid cells; wall height from settings.
 */
export function computePreviewBinSpec(
  dimensionsNumeric,
  recommendation,
  {
    gridX,
    gridY,
    previewClearanceMm,
    previewWallHeightMm,
    previewObjectRecessMm,
    geometry = null,
    orientationQuaternion = null,
  } = {},
) {
  const resolvedGridX = clampGridCellCount(
    gridX ?? recommendation?.gridX,
  )
  const resolvedGridY = clampGridCellCount(
    gridY ?? recommendation?.gridY,
  )
  const widthMm = resolvedGridX * GRIDFINITY_UNIT_MM
  const depthMm = resolvedGridY * GRIDFINITY_UNIT_MM
  const objectHeightMm = dimensionsNumeric.y

  const suggestedWallHeightMm = computePreviewWallHeightMm(objectHeightMm)
  const wallHeightMm = clampPreviewWallHeightMm(
    previewWallHeightMm ?? suggestedWallHeightMm,
    objectHeightMm,
  )
  const layout = computePreviewLayoutFromWallHeight(wallHeightMm)
  const binTopY = PREVIEW_BASE_HEIGHT_MM + wallHeightMm
  const binFloorY = PREVIEW_BASE_HEIGHT_MM
  const previewClearanceMmResolved = clampPreviewClearanceMm(
    previewClearanceMm ?? computeSuggestedPreviewClearanceMm(),
  )
  const recessOptions = {
    objectHeightMm,
    binTopY,
    binFloorY,
    geometry,
    quaternion: orientationQuaternion,
    previewClearanceMm: previewClearanceMmResolved,
  }
  const suggestedObjectRecessMm =
    computeSuggestedObjectRecessMm(recessOptions)
  const { minMm: objectRecessMinMm, maxMm: objectRecessMaxMm } =
    getPreviewObjectRecessLimits(recessOptions)
  const objectRecessMm = clampPreviewObjectRecessMm(
    previewObjectRecessMm ?? suggestedObjectRecessMm,
    recessOptions,
  )
  const suggestedPreviewClearanceMm = computeSuggestedPreviewClearanceMm()

  return {
    gridX: resolvedGridX,
    gridY: resolvedGridY,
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
