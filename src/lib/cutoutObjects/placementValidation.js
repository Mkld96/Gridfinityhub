import * as THREE from 'three'
import { getCombinedRotation } from '../modelOrientation/modelView.js'
import {
  computeContentWorldBoundingBox,
  getContentGroupPivotOffset,
} from '../modelOrientation/pivotPlacement.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { getClearanceShellGeometry } from '../gridfinity/buildClearanceShellGeometry.js'
import {
  computeMinAllowedWorldYMm,
} from '../gridfinity/previewObjectRecess.js'
import { PREVIEW_BASE_HEIGHT_MM } from '../gridfinity/previewBinLayout.js'
import { getEnabledCutoutObjects, getObjectRotation } from './cutoutObjectState.js'
import { objectExtendsOutsideBin } from './combinedObjectBounds.js'

/**
 * Stable geometric key for placement validation memoization.
 */
export function buildPlacementValidationKey(cutoutObjects, gridX, gridY) {
  const enabled = getEnabledCutoutObjects(cutoutObjects)
  const objectPart = enabled
    .map((object) =>
      [
        object.id,
        object.viewRevision ?? 0,
        object.meshRevision ?? 0,
        object.position?.x ?? 0,
        object.position?.z ?? 0,
        object.recessMm ?? 0,
        object.clearanceMm ?? 0,
        object.enabled === false ? 0 : 1,
      ].join(':'),
    )
    .sort()
    .join('|')

  return `${gridX}x${gridY}|${objectPart}`
}

function computeCutterWorldBoundingBox(object, binPreview) {
  if (!object?.geometry) {
    return null
  }

  const rotation = getCombinedRotation(
    object.autoOrientation,
    object.userRotation,
  )
  const cutterGeometry =
    getClearanceShellGeometry(object.geometry, object.clearanceMm ?? 0) ??
    object.geometry
  const pivotOffset = getContentGroupPivotOffset(cutterGeometry, rotation)
  const basePosition = resolveModelPlacement(object.geometry, rotation, {
    ...binPreview,
    objectRecessMm: object.recessMm,
  })
  const placement = new THREE.Vector3(
    basePosition.x + (object.position?.x ?? 0),
    basePosition.y,
    basePosition.z + (object.position?.z ?? 0),
  )

  return computeContentWorldBoundingBox(
    cutterGeometry,
    rotation,
    pivotOffset,
    placement,
  )
}

/**
 * @returns {Array<{ id: string, objectId: string | null, type: string, message: string }>}
 */
export function collectPlacementWarnings(
  cutoutObjects,
  binPreview,
  gridX,
  gridY,
) {
  /** @type {Map<string, { id: string, objectId: string | null, type: string, message: string }>} */
  const warningsById = new Map()
  const enabled = getEnabledCutoutObjects(cutoutObjects)

  if (cutoutObjects?.length && enabled.length === 0) {
    warningsById.set('no-enabled-objects', {
      id: 'no-enabled-objects',
      objectId: null,
      type: 'no-enabled-objects',
      message: 'No objects are enabled for cutout.',
    })
  }

  if (!binPreview) {
    return [...warningsById.values()]
  }

  const safeFloorY = computeMinAllowedWorldYMm(PREVIEW_BASE_HEIGHT_MM)
  let outsideFootprintObjectId = null

  for (const object of enabled) {
    if (!object.geometry) {
      warningsById.set(`${object.id}:invalid-mesh`, {
        id: `${object.id}:invalid-mesh`,
        objectId: object.id,
        type: 'invalid-mesh',
        message: `${object.name} has no usable mesh.`,
      })
      continue
    }

    if (
      !outsideFootprintObjectId &&
      objectExtendsOutsideBin(object, binPreview, gridX, gridY)
    ) {
      outsideFootprintObjectId = object.id
    }

    const cutterBox = computeCutterWorldBoundingBox(object, binPreview)
    if (cutterBox && !cutterBox.isEmpty() && cutterBox.min.y < safeFloorY - 0.01) {
      warningsById.set(`${object.id}:below-safe-floor`, {
        id: `${object.id}:below-safe-floor`,
        objectId: object.id,
        type: 'below-safe-floor',
        message: `${object.name} cutout may penetrate below the safe interior floor.`,
      })
    }
  }

  if (outsideFootprintObjectId) {
    warningsById.set('outside-selected-grid', {
      id: 'outside-selected-grid',
      objectId: outsideFootprintObjectId,
      type: 'outside-footprint',
      message: 'One or more objects extend outside the selected grid.',
    })
  }

  return [...warningsById.values()]
}
