import * as THREE from 'three'
import { getCombinedRotation } from '../modelOrientation/modelView.js'
import {
  computeContentWorldBoundingBox,
  getContentGroupPivotOffset,
} from '../modelOrientation/pivotPlacement.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { getObjectRotation } from './cutoutObjectState.js'

/**
 * @typedef {{
 *   objectId: string,
 *   min: { x: number, y: number, z: number },
 *   max: { x: number, y: number, z: number },
 *   center: { x: number, y: number, z: number },
 *   size: { x: number, y: number, z: number },
 * }} ObjectWorldBounds
 */

/**
 * Transformed world-space AABB for a cutout object (position + rotation).
 */
export function computeObjectWorldBounds(object, binPreview) {
  if (!object?.geometry || !binPreview) {
    return null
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

  if (!box || box.isEmpty()) {
    return null
  }

  const center = box.getCenter(new THREE.Vector3())
  const size = box.getSize(new THREE.Vector3())

  return {
    objectId: object.id,
    min: { x: box.min.x, y: box.min.y, z: box.min.z },
    max: { x: box.max.x, y: box.max.y, z: box.max.z },
    center: { x: center.x, y: center.y, z: center.z },
    size: { x: size.x, y: size.y, z: size.z },
  }
}

export function computeObjectsWorldBounds(objects, binPreview) {
  const results = []
  for (const object of objects ?? []) {
    const bounds = computeObjectWorldBounds(object, binPreview)
    if (bounds) {
      results.push(bounds)
    }
  }
  return results
}

export function getAxisComponent(value, axis) {
  if (axis === 'x' || axis === 'X') {
    return value.x
  }
  if (axis === 'y' || axis === 'Y') {
    return value.y
  }
  return value.z
}

export function setAxisComponent(target, axis, nextValue) {
  const result = { ...target }
  if (axis === 'x' || axis === 'X') {
    result.x = nextValue
  } else if (axis === 'y' || axis === 'Y') {
    result.y = nextValue
  } else {
    result.z = nextValue
  }
  return result
}

/**
 * Convert a desired world-space translation into cutout object state patches.
 * X/Z → position offsets; Y → recess (world up decreases recess).
 */
export function applyWorldTranslationToObject(object, delta, binPreview) {
  const next = {
    position: {
      x: (object.position?.x ?? 0) + (delta.x ?? 0),
      y: 0,
      z: (object.position?.z ?? 0) + (delta.z ?? 0),
    },
  }

  if (delta.y) {
    next.recessMm = (object.recessMm ?? 0) - delta.y
  }

  return next
}

export function getObjectRotationForBounds(object) {
  return getObjectRotation(object)
}
