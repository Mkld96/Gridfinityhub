import {
  computeCombinedDimensionsNumeric,
  recommendGridfinitySizeFromObjects,
} from '../cutoutObjects/combinedObjectBounds.js'
import { getEnabledCutoutObjects } from '../cutoutObjects/cutoutObjectState.js'
import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { PREVIEW_BASE_HEIGHT_MM } from '../gridfinity/previewBinLayout.js'
import { GRIDFINITY_UNIT_MM } from '../gridfinity/recommendGridSize.js'
import { buildBooleanCutoutGenerationFingerprint } from './booleanCutoutGenerationFingerprint.js'
import { buildBlankBodyCacheKeyFromSpec } from './blankBodyCacheKey.js'

function snapshotGridfinitySettings(settings) {
  return {
    gridX: settings.gridX,
    gridY: settings.gridY,
    previewWallHeightMm: settings.previewWallHeightMm,
    previewClearanceMm: settings.previewClearanceMm,
    previewObjectRecessMm: settings.previewObjectRecessMm,
  }
}

function snapshotCutoutObject(object) {
  return {
    id: object.id,
    assetId: object.assetId,
    name: object.name,
    sourceFileName: object.sourceFileName,
    geometry: object.geometry,
    autoOrientation: object.autoOrientation,
    userRotation: object.userRotation,
    dimensionsNumeric: object.dimensionsNumeric
      ? { ...object.dimensionsNumeric }
      : null,
    viewRevision: object.viewRevision ?? 0,
    meshRevision: object.meshRevision ?? 0,
    position: {
      x: object.position?.x ?? 0,
      y: object.position?.y ?? 0,
      z: object.position?.z ?? 0,
    },
    scale: {
      x: object.scale?.x ?? 1,
      y: object.scale?.y ?? 1,
      z: object.scale?.z ?? 1,
    },
    recessMm: object.recessMm ?? 0,
    clearanceMm: object.clearanceMm ?? 0,
    enabled: true,
  }
}

function snapshotDevOptions({
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  return {
    devUndersideStyle: devUndersideStyle ?? null,
    devExteriorFootprintProfile: devExteriorFootprintProfile ?? null,
    devUndersideHeightScale: devUndersideHeightScale ?? null,
    devUndersideVerticalDistribution: devUndersideVerticalDistribution ?? null,
    devSlopeInsetPerSide: devSlopeInsetPerSide ?? null,
  }
}

/**
 * Immutable export inputs captured at export start.
 * Geometry references are shared but React object records are cloned.
 */
export function buildMultiObjectExportSnapshot({
  cutoutObjects,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
  ignoreInternalCavities = false,
}) {
  const enabledObjects = getEnabledCutoutObjects(cutoutObjects).map(
    snapshotCutoutObject,
  )
  const gridfinitySnapshot = snapshotGridfinitySettings(gridfinitySettings)
  const devOptions = snapshotDevOptions({
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  })

  const fingerprint = buildBooleanCutoutGenerationFingerprint({
    cutoutObjects: enabledObjects,
    gridfinitySettings: gridfinitySnapshot,
    ...devOptions,
    ignoreInternalCavities,
  })

  const preliminaryPreview = {
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm: gridfinitySnapshot.previewWallHeightMm,
    widthMm: gridfinitySnapshot.gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridfinitySnapshot.gridY * GRIDFINITY_UNIT_MM,
    objectRecessMm: 0,
  }

  const combinedDimensions =
    computeCombinedDimensionsNumeric(enabledObjects, preliminaryPreview) ??
    enabledObjects[0]?.dimensionsNumeric

  const combinedRecommendation = recommendGridfinitySizeFromObjects(
    enabledObjects,
    preliminaryPreview,
  )

  const spec = computePreviewBinSpec(combinedDimensions, combinedRecommendation, {
    gridX: gridfinitySnapshot.gridX,
    gridY: gridfinitySnapshot.gridY,
    previewClearanceMm: gridfinitySnapshot.previewClearanceMm,
    previewWallHeightMm: gridfinitySnapshot.previewWallHeightMm,
    previewObjectRecessMm: gridfinitySnapshot.previewObjectRecessMm,
    geometry: enabledObjects[0]?.geometry,
    orientationQuaternion: null,
  })

  const blankFingerprint = buildBlankBodyCacheKeyFromSpec(spec, devOptions)

  return {
    fingerprint,
    blankFingerprint,
    enabledObjectCount: enabledObjects.length,
    objectIds: enabledObjects.map((object) => object.id),
    cutoutObjects: enabledObjects,
    gridfinitySettings: gridfinitySnapshot,
    ignoreInternalCavities: ignoreInternalCavities === true,
    ...devOptions,
    createdAtMs: performance.now(),
  }
}
