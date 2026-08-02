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
import { GRIDFINITY_UNIT_MM } from './recommendGridSize.js'
import {
  computeCombinedDimensionsNumeric,
  recommendGridfinitySizeFromObjects,
} from '../cutoutObjects/combinedObjectBounds.js'
import { getEnabledCutoutObjects } from '../cutoutObjects/cutoutObjectState.js'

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

/** Refresh suggestions from combined enabled-object bounds; limits from selected object. */
export function mergeGridfinitySettingsFromCutoutObjects(
  previous,
  cutoutObjects,
  selectedObject = null,
) {
  const enabled = getEnabledCutoutObjects(cutoutObjects)
  const objects = enabled.length ? enabled : cutoutObjects
  if (!objects.length) {
    return previous
  }

  const preliminaryPreview = {
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm: previous.previewWallHeightMm,
    widthMm: previous.gridX * GRIDFINITY_UNIT_MM,
    depthMm: previous.gridY * GRIDFINITY_UNIT_MM,
    objectRecessMm: 0,
  }

  const combinedDimensions =
    computeCombinedDimensionsNumeric(objects, preliminaryPreview) ??
    objects[0].dimensionsNumeric
  const combinedRecommendation = recommendGridfinitySizeFromObjects(
    objects,
    preliminaryPreview,
  )

  const modelHeight = sanitizeDimensionMm(combinedDimensions.y)
  const { minMm, maxMm } = getPreviewWallHeightLimits(modelHeight)
  const suggestedWallHeightMm = computePreviewWallHeightMm(modelHeight)
  const { minMm: clearanceMinMm, maxMm: clearanceMaxMm } =
    getPreviewClearanceLimits()
  const suggestedPreviewClearanceMm = computeSuggestedPreviewClearanceMm()

  const selectedModelView = selectedObject
    ? {
        geometry: selectedObject.geometry,
        autoOrientation: selectedObject.autoOrientation,
        userRotation: selectedObject.userRotation,
      }
    : null

  return refreshPreviewPlacementFields(
    {
      ...previous,
      suggestedGridX: clampGridCellCount(combinedRecommendation.gridX),
      suggestedGridY: clampGridCellCount(combinedRecommendation.gridY),
      heightMm: defaultBinHeightMm(
        modelHeight,
        combinedRecommendation.clearanceMm,
      ),
      clearanceMm: combinedRecommendation.clearanceMm,
      objectHeightMm: modelHeight,
      suggestedWallHeightMm,
      previewWallHeightMinMm: minMm,
      previewWallHeightMaxMm: maxMm,
      suggestedPreviewClearanceMm,
      previewClearanceMinMm: clearanceMinMm,
      previewClearanceMaxMm: clearanceMaxMm,
    },
    selectedModelView,
    { recessMode: 'preserve' },
  )
}

const SUGGESTION_FIELD_KEYS = [
  'suggestedGridX',
  'suggestedGridY',
  'heightMm',
  'clearanceMm',
  'objectHeightMm',
  'suggestedWallHeightMm',
  'previewWallHeightMinMm',
  'previewWallHeightMaxMm',
  'suggestedPreviewClearanceMm',
  'previewClearanceMinMm',
  'previewClearanceMaxMm',
  'suggestedObjectRecessMm',
  'previewObjectRecessMinMm',
  'previewObjectRecessMaxMm',
  'previewObjectRecessMm',
  'previewWallHeightMm',
  'previewClearanceMm',
]

export function areGridfinitySuggestionFieldsEqual(a, b, { includeGridSize = false } = {}) {
  if (!a || !b) {
    return false
  }

  const keys = includeGridSize
    ? ['gridX', 'gridY', ...SUGGESTION_FIELD_KEYS]
    : SUGGESTION_FIELD_KEYS

  return keys.every((key) => a[key] === b[key])
}

/**
 * Auto grid sizing applies only for a single enabled cutout object.
 * Multi-object editing keeps the user-selected grid and bin height.
 */
export function isEffectiveAutoGridSizeEnabled(
  autoGridSizeEnabled,
  enabledObjectCount,
) {
  return Boolean(autoGridSizeEnabled) && enabledObjectCount === 1
}

export function applyAutoGridSize(settings, autoGridSizeEnabled) {
  if (!autoGridSizeEnabled) {
    return settings
  }

  const suggestedX = settings.suggestedGridX ?? settings.gridX
  const suggestedY = settings.suggestedGridY ?? settings.gridY

  return {
    ...settings,
    gridX: Math.max(settings.gridX, suggestedX),
    gridY: Math.max(settings.gridY, suggestedY),
  }
}

/**
 * Preserve user-selected grid and bin height while still refreshing suggestions.
 */
export function preserveManualGridDimensions(previous, merged) {
  return {
    ...merged,
    gridX: previous.gridX,
    gridY: previous.gridY,
    previewWallHeightMm: previous.previewWallHeightMm,
  }
}
