import { normalizeProjectName } from './projectName.js'
import {
  PROJECT_FORMAT_ID,
  PROJECT_FORMAT_VERSION,
  PROJECT_PERSISTED_GRIDFINITY_KEYS,
  SOURCE_GEOMETRY_ENCODING,
  SOURCE_GEOMETRY_FILE_TYPE,
} from './projectFormat.js'
import { arrayBufferToBase64 } from './base64.js'
import { getSourceGeometryForAsset } from './sourceGeometryCache.js'
import { exportGeometryToStlArrayBuffer } from '../loadStlFromArrayBuffer.js'
import { buildBlankBodyCacheKeyFromSpec } from '../booleanCutout/blankBodyCacheKey.js'
import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { PREVIEW_BASE_HEIGHT_MM } from '../gridfinity/previewBinLayout.js'
import { GRIDFINITY_UNIT_MM } from '../gridfinity/recommendGridSize.js'
import {
  computeCombinedDimensionsNumeric,
  recommendGridfinitySizeFromObjects,
} from '../cutoutObjects/combinedObjectBounds.js'
import { getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'

function serializeQuaternion(quaternion) {
  if (!quaternion) {
    return { x: 0, y: 0, z: 0, w: 1 }
  }
  return {
    x: quaternion.x ?? 0,
    y: quaternion.y ?? 0,
    z: quaternion.z ?? 0,
    w: quaternion.w ?? 1,
  }
}

function serializeBlankSettings(gridfinitySettings) {
  const blankSettings = {}
  for (const key of PROJECT_PERSISTED_GRIDFINITY_KEYS) {
    blankSettings[key] = gridfinitySettings?.[key]
  }
  return blankSettings
}

function resolveSourceGeometryForAsset(object) {
  const cached = getSourceGeometryForAsset(object.assetId)
  if (cached?.arrayBuffer) {
    return {
      arrayBuffer: cached.arrayBuffer,
      fileName: cached.fileName ?? object.sourceFileName ?? 'model.stl',
    }
  }

  if (!object.geometry) {
    return null
  }

  const stlBuffer = exportGeometryToStlArrayBuffer(object.geometry)
  return {
    arrayBuffer: stlBuffer,
    fileName: object.sourceFileName ?? `${object.name || 'model'}.stl`,
  }
}

function serializeObject(object, encodedGeometryByAssetId) {
  let encoded = encodedGeometryByAssetId.get(object.assetId)
  if (!encoded) {
    const source = resolveSourceGeometryForAsset(object)
    if (!source) {
      throw new Error(
        `Object "${object.name ?? object.id}" has no recoverable source geometry.`,
      )
    }
    encoded = {
      encoding: SOURCE_GEOMETRY_ENCODING,
      fileType: SOURCE_GEOMETRY_FILE_TYPE,
      originalFileName: source.fileName,
      data: arrayBufferToBase64(source.arrayBuffer),
    }
    encodedGeometryByAssetId.set(object.assetId, encoded)
  }

  return {
    id: object.id,
    name: object.name,
    enabled: object.enabled !== false,
    visible: object.visible !== false,
    sourceGeometry: encoded,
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
    autoOrientation: serializeQuaternion(object.autoOrientation),
    userRotation: serializeQuaternion(object.userRotation),
    clearanceMm: object.clearanceMm ?? 0,
    recessMm: object.recessMm ?? 0,
    viewRevision: object.viewRevision ?? 0,
    meshRevision: object.meshRevision ?? 0,
  }
}

export function serializeProjectDocument({
  cutoutObjects,
  gridfinitySettings,
  autoGridSizeEnabled,
  selectedObjectId,
  selectedObjectIds,
  snapAlignmentEnabled,
  moveSelectionTogether,
  accurateBackgroundModel,
  autoCutoutUpdate,
  ignoreInternalCavities = false,
  projectName,
}) {
  const encodedGeometryByAssetId = new Map()
  const objects = (cutoutObjects ?? []).map((object) =>
    serializeObject(object, encodedGeometryByAssetId),
  )

  const blankSettings = serializeBlankSettings(gridfinitySettings)

  return {
    format: PROJECT_FORMAT_ID,
    version: PROJECT_FORMAT_VERSION,
    savedAt: new Date().toISOString(),
    projectName: normalizeProjectName(projectName),
    blankSettings,
    objects,
    uiState: {
      autoGridSizeEnabled: autoGridSizeEnabled !== false,
      selectedObjectId: selectedObjectId ?? null,
      selectedObjectIds: selectedObjectIds ?? [],
      snapAlignmentEnabled: snapAlignmentEnabled !== false,
      moveSelectionTogether: moveSelectionTogether === true,
      accurateBackgroundModel: accurateBackgroundModel !== false,
      autoCutoutUpdate: autoCutoutUpdate !== false,
      ignoreInternalCavities: ignoreInternalCavities === true,
    },
  }
}

export function computeProjectBlankFingerprint({
  cutoutObjects,
  gridfinitySettings,
}) {
  const preliminaryPreview = {
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm: gridfinitySettings.previewWallHeightMm,
    widthMm: gridfinitySettings.gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridfinitySettings.gridY * GRIDFINITY_UNIT_MM,
    objectRecessMm: 0,
  }
  const combinedDimensions =
    computeCombinedDimensionsNumeric(cutoutObjects, preliminaryPreview) ??
    cutoutObjects[0]?.dimensionsNumeric
  const combinedRecommendation = recommendGridfinitySizeFromObjects(
    cutoutObjects,
    preliminaryPreview,
  )
  const spec = computePreviewBinSpec(combinedDimensions, combinedRecommendation, {
    gridX: gridfinitySettings.gridX,
    gridY: gridfinitySettings.gridY,
    previewClearanceMm: gridfinitySettings.previewClearanceMm,
    previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
    previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
    geometry: cutoutObjects[0]?.geometry,
    orientationQuaternion: cutoutObjects[0]
      ? getObjectRotation(cutoutObjects[0])
      : null,
  })
  return buildBlankBodyCacheKeyFromSpec(spec)
}

export function serializeProjectToJson(document) {
  return JSON.stringify(document, null, 2)
}
