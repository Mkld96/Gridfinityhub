import * as THREE from 'three'
import { computeCombinedWorldBoundingBox } from './combinedObjectBounds.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { getObjectRotation } from './cutoutObjectState.js'

/**
 * Place a new object near the current enabled group center.
 */
export function computeInitialPositionForNewObject(
  existingObjects,
  newObject,
  binPreview,
) {
  const enabled = (existingObjects ?? []).filter((object) => object.enabled)
  if (enabled.length === 0 || !newObject?.geometry) {
    return { x: 0, y: 0, z: 0 }
  }

  const groupBox = computeCombinedWorldBoundingBox(enabled, binPreview)
  if (!groupBox) {
    return { x: 0, y: 0, z: 0 }
  }

  const groupCenter = groupBox.getCenter(new THREE.Vector3())
  const rotation = getObjectRotation(newObject)
  const basePosition = resolveModelPlacement(newObject.geometry, rotation, {
    ...binPreview,
    objectRecessMm: newObject.recessMm,
  })

  return {
    x: groupCenter.x - basePosition.x,
    y: 0,
    z: groupCenter.z - basePosition.z,
  }
}
