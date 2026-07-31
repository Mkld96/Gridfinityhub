import * as THREE from 'three'
import { getCombinedRotation } from '../modelOrientation/modelView.js'
import { getContentGroupPivotOffset } from '../modelOrientation/pivotPlacement.js'
import { computeContentWorldBoundingBox } from '../modelOrientation/pivotPlacement.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { recommendGridfinitySize } from '../gridfinity/recommendGridSize.js'
import { GRIDFINITY_UNIT_MM } from '../gridfinity/recommendGridSize.js'
import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { PREVIEW_BASE_HEIGHT_MM } from '../gridfinity/previewBinLayout.js'
import { getEnabledCutoutObjects, getObjectRotation } from './cutoutObjectState.js'

const _size = new THREE.Vector3()

/**
 * Union world bounding box of all enabled cutout objects after transforms.
 */
export function computeCombinedWorldBoundingBox(
  cutoutObjects,
  binPreview,
) {
  const box = new THREE.Box3()
  let hasPoints = false

  for (const object of cutoutObjects ?? []) {
    if (!object.enabled || !object.geometry) {
      continue
    }

    const rotation = getCombinedRotation(
      object.autoOrientation,
      object.userRotation,
    )
    const pivotOffset = getContentGroupPivotOffset(object.geometry, rotation)
    const basePosition = resolveModelPlacement(object.geometry, rotation, {
      ...binPreview,
      objectRecessMm: object.recessMm,
    })
    const placement = new THREE.Vector3(
      basePosition.x + (object.position?.x ?? 0),
      basePosition.y,
      basePosition.z + (object.position?.z ?? 0),
    )

    const objectBox = computeContentWorldBoundingBox(
      object.geometry,
      rotation,
      pivotOffset,
      placement,
    )

    if (!objectBox.isEmpty()) {
      box.union(objectBox)
      hasPoints = true
    }
  }

  return hasPoints ? box : null
}

export function computeCombinedDimensionsNumeric(cutoutObjects, binPreview) {
  const box = computeCombinedWorldBoundingBox(cutoutObjects, binPreview)
  if (!box) {
    return null
  }

  box.getSize(_size)
  return {
    x: _size.x,
    y: _size.y,
    z: _size.z,
  }
}

export function recommendGridfinitySizeFromObjects(
  cutoutObjects,
  binPreview,
  { clearanceMm, usabilityBufferMm } = {},
) {
  const dimensions = computeCombinedDimensionsNumeric(cutoutObjects, binPreview)
  if (!dimensions) {
    return recommendGridfinitySize({ x: 0, y: 0, z: 0 })
  }

  const enabled = (cutoutObjects ?? []).filter((object) => object.enabled)
  const avgClearance =
    enabled.length > 0
      ? enabled.reduce((sum, object) => sum + (object.clearanceMm ?? 0), 0) /
        enabled.length
      : clearanceMm

  return recommendGridfinitySize(dimensions, {
    clearanceMm: clearanceMm ?? avgClearance,
    usabilityBufferMm,
  })
}

export function objectExtendsOutsideBin(object, binPreview, gridX, gridY) {
  if (!object?.enabled || !binPreview) {
    return false
  }

  const rotation = getCombinedRotation(
    object.autoOrientation,
    object.userRotation,
  )
  const pivotOffset = getContentGroupPivotOffset(object.geometry, rotation)
  const basePosition = resolveModelPlacement(object.geometry, rotation, {
    ...binPreview,
    objectRecessMm: object.recessMm,
  })
  const placement = new THREE.Vector3(
    basePosition.x + (object.position?.x ?? 0),
    basePosition.y,
    basePosition.z + (object.position?.z ?? 0),
  )
  const box = computeContentWorldBoundingBox(
    object.geometry,
    rotation,
    pivotOffset,
    placement,
  )
  if (box.isEmpty()) {
    return false
  }

  const halfW = (gridX * GRIDFINITY_UNIT_MM) / 2
  const halfD = (gridY * GRIDFINITY_UNIT_MM) / 2

  return (
    box.min.x < -halfW ||
    box.max.x > halfW ||
    box.min.z < -halfD ||
    box.max.z > halfD
  )
}

export function listObjectsOutsideBin(cutoutObjects, binPreview, gridX, gridY) {
  return (cutoutObjects ?? []).filter(
    (object) =>
      object.enabled &&
      objectExtendsOutsideBin(object, binPreview, gridX, gridY),
  )
}

function buildPreliminaryBinPreview(gridfinitySettings) {
  return {
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm: gridfinitySettings.previewWallHeightMm,
    widthMm: gridfinitySettings.gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridfinitySettings.gridY * GRIDFINITY_UNIT_MM,
    objectRecessMm: 0,
  }
}

/**
 * Shared bin shell dimensions from the union of enabled cutout objects.
 */
export function computeSharedBinPlacement(cutoutObjects, gridfinitySettings) {
  const enabled = getEnabledCutoutObjects(cutoutObjects)
  const objects = enabled.length ? enabled : cutoutObjects
  if (!objects?.length) {
    return null
  }

  const preliminaryPreview = buildPreliminaryBinPreview(gridfinitySettings)
  const combinedDimensions =
    computeCombinedDimensionsNumeric(objects, preliminaryPreview) ??
    objects[0].dimensionsNumeric
  const combinedRecommendation = recommendGridfinitySizeFromObjects(
    objects,
    preliminaryPreview,
  )

  const spec = computePreviewBinSpec(
    combinedDimensions,
    combinedRecommendation,
    {
      gridX: gridfinitySettings.gridX,
      gridY: gridfinitySettings.gridY,
      previewClearanceMm: gridfinitySettings.previewClearanceMm,
      previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
      previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
      geometry: objects[0].geometry,
      orientationQuaternion: getObjectRotation(objects[0]),
    },
  )

  return {
    objectHeightMm: combinedDimensions.y,
    previewClearanceMm: gridfinitySettings.previewClearanceMm,
    ...spec,
  }
}

export function computeObjectBinPlacement(sharedBinPlacement, object) {
  if (!sharedBinPlacement || !object) {
    return null
  }

  return {
    ...sharedBinPlacement,
    objectRecessMm: object.recessMm ?? 0,
    previewClearanceMm: object.clearanceMm ?? sharedBinPlacement.previewClearanceMm,
  }
}
