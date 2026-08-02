import {
  createModelId,
  createModelViewState,
  getCombinedRotation,
  resetModelRotation,
  rotateUserModel90,
} from '../modelOrientation/modelView.js'
import { registerCutoutAsset } from './cutoutAssetRegistry.js'
import { storeSourceGeometryForAsset } from '../project/sourceGeometryCache.js'

export const DEFAULT_OBJECT_POSITION = { x: 0, y: 0, z: 0 }
export const DEFAULT_OBJECT_SCALE = { x: 1, y: 1, z: 1 }

export function sanitizeCutoutObjectName(fileName) {
  if (fileName == null || String(fileName).trim() === '') {
    return 'Model'
  }
  return String(fileName).replace(/\.[^.\\/]+$/, '').trim() || 'Model'
}

/**
 * @typedef {import('three').BufferGeometry} BufferGeometry
 */

/**
 * Create a cutout object from an STL load result.
 */
export function createCutoutObjectFromLoad(loadResult, settings = {}) {
  const id = createModelId()
  const modelView = createModelViewState(loadResult.geometry, {
    modelId: id,
    sourceObjectUrl: loadResult.objectUrl,
    sourceFileName: loadResult.fileName,
  })

  const asset = registerCutoutAsset({
    geometry: modelView.geometry,
    sourceObjectUrl: loadResult.objectUrl,
    sourceFileName: loadResult.fileName,
    meshRevision: 0,
  })

  if (loadResult.sourceArrayBuffer) {
    storeSourceGeometryForAsset(
      asset.assetId,
      loadResult.sourceArrayBuffer,
      loadResult.fileName,
    )
  }

  return {
    id,
    assetId: asset.assetId,
    name: sanitizeCutoutObjectName(loadResult.fileName),
    sourceFileName: loadResult.fileName,
    sourceObjectUrl: loadResult.objectUrl,
    geometry: modelView.geometry,
    autoOrientation: modelView.autoOrientation,
    userRotation: modelView.userRotation,
    dimensionsMm: modelView.dimensionsMm,
    dimensionsNumeric: modelView.dimensionsNumeric,
    gridfinityRecommendation: modelView.gridfinityRecommendation,
    viewRevision: 0,
    meshRevision: 0,
    position: { ...DEFAULT_OBJECT_POSITION },
    scale: { ...DEFAULT_OBJECT_SCALE },
    recessMm: settings.previewObjectRecessMm ?? 0,
    clearanceMm: settings.previewClearanceMm ?? 0,
    visible: true,
    enabled: true,
  }
}

/** Adapter for legacy single-model consumers. */
export function cutoutObjectToModelView(object) {
  if (!object) {
    return null
  }

  return {
    modelId: object.id,
    sourceObjectUrl: object.sourceObjectUrl,
    sourceFileName: object.sourceFileName,
    geometry: object.geometry,
    autoOrientation: object.autoOrientation,
    userRotation: object.userRotation,
    dimensionsMm: object.dimensionsMm,
    dimensionsNumeric: object.dimensionsNumeric,
    gridfinityRecommendation: object.gridfinityRecommendation,
    viewRevision: object.viewRevision,
  }
}

export function getSelectedCutoutObject(cutoutObjects, selectedObjectId) {
  if (!cutoutObjects?.length) {
    return null
  }
  return (
    cutoutObjects.find((object) => object.id === selectedObjectId) ??
    cutoutObjects[0]
  )
}

export function getEnabledCutoutObjects(cutoutObjects) {
  return (cutoutObjects ?? []).filter((object) => object.enabled)
}

export function updateCutoutObject(cutoutObjects, objectId, patch) {
  return cutoutObjects.map((object) =>
    object.id === objectId ? { ...object, ...patch } : object,
  )
}

export function removeCutoutObject(cutoutObjects, objectId) {
  return cutoutObjects.filter((object) => object.id !== objectId)
}

export function rotateCutoutObject90(object, axis) {
  const modelView = cutoutObjectToModelView(object)
  const next = rotateUserModel90(modelView, axis)
  return {
    ...object,
    autoOrientation: next.autoOrientation,
    userRotation: next.userRotation,
    dimensionsMm: next.dimensionsMm,
    dimensionsNumeric: next.dimensionsNumeric,
    gridfinityRecommendation: next.gridfinityRecommendation,
    viewRevision: next.viewRevision,
  }
}

export function resetCutoutObjectRotation(object) {
  const modelView = cutoutObjectToModelView(object)
  const next = resetModelRotation(modelView)
  return {
    ...object,
    autoOrientation: next.autoOrientation,
    userRotation: next.userRotation,
    dimensionsMm: next.dimensionsMm,
    dimensionsNumeric: next.dimensionsNumeric,
    gridfinityRecommendation: next.gridfinityRecommendation,
    viewRevision: next.viewRevision,
  }
}

export function getCutoutObjectsSignature(cutoutObjects) {
  return (cutoutObjects ?? [])
    .map((object) => object.id)
    .sort()
    .join(',')
}

export function getObjectRotation(object) {
  return getCombinedRotation(object.autoOrientation, object.userRotation)
}
