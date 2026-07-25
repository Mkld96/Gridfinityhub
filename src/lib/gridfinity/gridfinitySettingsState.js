import { defaultBinHeightMm } from './defaultBinHeight.js'
import { DEFAULT_FINGER_CLEARANCE_MM } from './previewBinDimensions.js'
import {
  clampPreviewWallHeightMm,
  computePreviewWallHeightMm,
  getPreviewWallHeightLimits,
  PREVIEW_BASE_HEIGHT_MM,
} from './previewBinLayout.js'
import {
  clampPreviewObjectRecessMm,
  computeSuggestedObjectRecessMm,
  getPreviewObjectRecessLimits,
} from './previewObjectRecess.js'
import {
  computeSuggestedPreviewClearanceMm,
  getPreviewClearanceLimits,
} from './previewClearance.js'

export const DEFAULT_GRIDFINITY_SETTINGS = {
  gridX: 1,
  gridY: 1,
  heightMm: 42,
  clearanceMm: 1,
  fingerClearanceMm: DEFAULT_FINGER_CLEARANCE_MM,
  suggestedWallHeightMm: 8,
  previewWallHeightMm: 8,
  previewWallHeightMinMm: 8,
  previewWallHeightMaxMm: 70,
  objectHeightMm: 0,
  suggestedObjectRecessMm: 0,
  previewObjectRecessMm: 0,
  previewObjectRecessMinMm: 0,
  previewObjectRecessMaxMm: 0,
  suggestedPreviewClearanceMm: 1.5,
  previewClearanceMm: 1.5,
  previewClearanceMinMm: 0,
  previewClearanceMaxMm: 12,
}

export function sanitizeDimensionMm(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0
  }
  return value
}

export function refreshPreviewPlacementFields(settings) {
  const objectHeightMm = sanitizeDimensionMm(settings.objectHeightMm)
  const previewWallHeightMm = clampPreviewWallHeightMm(
    settings.previewWallHeightMm,
    objectHeightMm,
  )
  const binTopY = PREVIEW_BASE_HEIGHT_MM + previewWallHeightMm
  const binFloorY = PREVIEW_BASE_HEIGHT_MM
  const { minMm: recessMinMm, maxMm: recessMaxMm } =
    getPreviewObjectRecessLimits(objectHeightMm, binTopY, binFloorY)
  const suggestedObjectRecessMm = computeSuggestedObjectRecessMm(
    objectHeightMm,
    binTopY,
    binFloorY,
  )
  const previewObjectRecessMm = clampPreviewObjectRecessMm(
    settings.previewObjectRecessMm,
    objectHeightMm,
    binTopY,
    binFloorY,
  )

  return {
    ...settings,
    objectHeightMm,
    previewWallHeightMm,
    suggestedObjectRecessMm,
    previewObjectRecessMinMm: recessMinMm,
    previewObjectRecessMaxMm: recessMaxMm,
    previewObjectRecessMm,
  }
}

export function gridfinitySettingsFromModel(modelView) {
  const modelHeight = sanitizeDimensionMm(modelView.dimensionsNumeric.y)
  const { minMm, maxMm } = getPreviewWallHeightLimits(modelHeight)
  const suggestedWallHeightMm = computePreviewWallHeightMm(modelHeight)
  const binTopY = PREVIEW_BASE_HEIGHT_MM + suggestedWallHeightMm
  const binFloorY = PREVIEW_BASE_HEIGHT_MM
  const suggestedObjectRecessMm = computeSuggestedObjectRecessMm(
    modelHeight,
    binTopY,
    binFloorY,
  )
  const { minMm: recessMinMm, maxMm: recessMaxMm } =
    getPreviewObjectRecessLimits(modelHeight, binTopY, binFloorY)
  const { minMm: clearanceMinMm, maxMm: clearanceMaxMm } =
    getPreviewClearanceLimits()
  const suggestedPreviewClearanceMm = computeSuggestedPreviewClearanceMm()

  return {
    gridX: modelView.gridfinityRecommendation.gridX,
    gridY: modelView.gridfinityRecommendation.gridY,
    heightMm: defaultBinHeightMm(
      modelHeight,
      modelView.gridfinityRecommendation.clearanceMm,
    ),
    clearanceMm: modelView.gridfinityRecommendation.clearanceMm,
    fingerClearanceMm: DEFAULT_FINGER_CLEARANCE_MM,
    suggestedWallHeightMm,
    previewWallHeightMm: suggestedWallHeightMm,
    previewWallHeightMinMm: minMm,
    previewWallHeightMaxMm: maxMm,
    objectHeightMm: modelHeight,
    suggestedObjectRecessMm,
    previewObjectRecessMm: suggestedObjectRecessMm,
    previewObjectRecessMinMm: recessMinMm,
    previewObjectRecessMaxMm: recessMaxMm,
    suggestedPreviewClearanceMm,
    previewClearanceMm: suggestedPreviewClearanceMm,
    previewClearanceMinMm: clearanceMinMm,
    previewClearanceMaxMm: clearanceMaxMm,
  }
}

/** Keep user preview tunables; refresh model-derived suggestions and limits. */
export function mergeGridfinitySettingsFromModelView(previous, modelView) {
  const derived = gridfinitySettingsFromModel(modelView)

  return refreshPreviewPlacementFields({
    ...previous,
    gridX: derived.gridX,
    gridY: derived.gridY,
    heightMm: derived.heightMm,
    clearanceMm: derived.clearanceMm,
    objectHeightMm: derived.objectHeightMm,
    suggestedWallHeightMm: derived.suggestedWallHeightMm,
    previewWallHeightMinMm: derived.previewWallHeightMinMm,
    previewWallHeightMaxMm: derived.previewWallHeightMaxMm,
    suggestedObjectRecessMm: derived.suggestedObjectRecessMm,
    previewObjectRecessMinMm: derived.previewObjectRecessMinMm,
    previewObjectRecessMaxMm: derived.previewObjectRecessMaxMm,
    suggestedPreviewClearanceMm: derived.suggestedPreviewClearanceMm,
    previewClearanceMinMm: derived.previewClearanceMinMm,
    previewClearanceMaxMm: derived.previewClearanceMaxMm,
    previewWallHeightMm: previous.previewWallHeightMm,
    previewObjectRecessMm: previous.previewObjectRecessMm,
    previewClearanceMm: previous.previewClearanceMm,
    fingerClearanceMm: previous.fingerClearanceMm,
  })
}
