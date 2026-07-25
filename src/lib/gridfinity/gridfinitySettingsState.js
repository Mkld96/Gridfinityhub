import { defaultBinHeightMm } from './defaultBinHeight.js'
import { DEFAULT_FINGER_CLEARANCE_MM } from './previewBinDimensions.js'
import { getCombinedRotation } from '../modelOrientation/modelView.js'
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
import { clampGridCellCount } from './gridCellCount.js'

export const DEFAULT_GRIDFINITY_SETTINGS = {
  gridX: 1,
  gridY: 1,
  suggestedGridX: 1,
  suggestedGridY: 1,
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

function buildRecessOptions(settings, modelView, binTopY, binFloorY, objectHeightMm) {
  const options = {
    objectHeightMm,
    binTopY,
    binFloorY,
    previewClearanceMm: settings.previewClearanceMm ?? 0,
  }

  if (modelView?.geometry) {
    options.geometry = modelView.geometry
    options.quaternion = getCombinedRotation(
      modelView.autoOrientation,
      modelView.userRotation,
    )
  }

  return options
}

export function refreshPreviewPlacementFields(
  settings,
  modelView = null,
  { recessMode = 'preserve' } = {},
) {
  const objectHeightMm = sanitizeDimensionMm(settings.objectHeightMm)
  const previewWallHeightMm = clampPreviewWallHeightMm(
    settings.previewWallHeightMm,
    objectHeightMm,
  )
  const binTopY = PREVIEW_BASE_HEIGHT_MM + previewWallHeightMm
  const binFloorY = PREVIEW_BASE_HEIGHT_MM
  const recessOptions = buildRecessOptions(
    settings,
    modelView,
    binTopY,
    binFloorY,
    objectHeightMm,
  )
  const { minMm: recessMinMm, maxMm: recessMaxMm } =
    getPreviewObjectRecessLimits(recessOptions)
  const suggestedObjectRecessMm =
    computeSuggestedObjectRecessMm(recessOptions)
  const previewObjectRecessMm =
    recessMode === 'suggested'
      ? suggestedObjectRecessMm
      : clampPreviewObjectRecessMm(
          settings.previewObjectRecessMm,
          recessOptions,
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
  const { minMm: clearanceMinMm, maxMm: clearanceMaxMm } =
    getPreviewClearanceLimits()
  const suggestedPreviewClearanceMm = computeSuggestedPreviewClearanceMm()

  const baseSettings = {
    gridX: clampGridCellCount(modelView.gridfinityRecommendation.gridX),
    gridY: clampGridCellCount(modelView.gridfinityRecommendation.gridY),
    suggestedGridX: clampGridCellCount(modelView.gridfinityRecommendation.gridX),
    suggestedGridY: clampGridCellCount(modelView.gridfinityRecommendation.gridY),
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
    suggestedPreviewClearanceMm,
    previewClearanceMm: suggestedPreviewClearanceMm,
    previewClearanceMinMm: clearanceMinMm,
    previewClearanceMaxMm: clearanceMaxMm,
  }

  return refreshPreviewPlacementFields(baseSettings, modelView, {
    recessMode: 'suggested',
  })
}

/** Keep user preview tunables; refresh model-derived suggestions and limits. */
export function mergeGridfinitySettingsFromModelView(previous, modelView) {
  const derived = gridfinitySettingsFromModel(modelView)

  return refreshPreviewPlacementFields(
    {
      ...previous,
      suggestedGridX: derived.suggestedGridX,
      suggestedGridY: derived.suggestedGridY,
      heightMm: derived.heightMm,
      clearanceMm: derived.clearanceMm,
      objectHeightMm: derived.objectHeightMm,
      suggestedWallHeightMm: derived.suggestedWallHeightMm,
      previewWallHeightMinMm: derived.previewWallHeightMinMm,
      previewWallHeightMaxMm: derived.previewWallHeightMaxMm,
      suggestedPreviewClearanceMm: derived.suggestedPreviewClearanceMm,
      previewClearanceMinMm: derived.previewClearanceMinMm,
      previewClearanceMaxMm: derived.previewClearanceMaxMm,
      previewWallHeightMm: previous.previewWallHeightMm,
      previewClearanceMm: previous.previewClearanceMm,
      fingerClearanceMm: previous.fingerClearanceMm,
    },
    modelView,
    { recessMode: 'suggested' },
  )
}
