import * as THREE from 'three'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import {
  computeObjectDisplayCenterLocal,
  getContentGroupPivotOffset,
} from '../modelOrientation/pivotPlacement.js'

const TRANSFORM_EPSILON = 0.001

function nearlyEqual(a, b) {
  return Math.abs(a - b) <= TRANSFORM_EPSILON
}

function vectorMatches(a, b) {
  return (
    nearlyEqual(a.x, b.x) &&
    nearlyEqual(a.y, b.y) &&
    nearlyEqual(a.z, b.z)
  )
}

function quaternionMatches(a, b) {
  const dot = Math.abs(a.dot(b))
  return dot >= 1 - 1e-4
}

/**
 * Compare editor guide placement with the worker cutter placement path.
 */
export function buildGuideCutterTransformMatch({
  geometry,
  quaternion,
  positionOffset,
  binPreview,
}) {
  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  const displayCenterLocal = computeObjectDisplayCenterLocal(
    geometry,
    quaternion,
    pivotOffset,
  )

  const basePosition = resolveModelPlacement(geometry, quaternion, binPreview)
  const guidePosition = new THREE.Vector3(
    basePosition.x + (positionOffset?.x ?? 0) + displayCenterLocal.x,
    basePosition.y + displayCenterLocal.y,
    basePosition.z + (positionOffset?.z ?? 0) + displayCenterLocal.z,
  )
  const workerPosition = new THREE.Vector3(
    basePosition.x + (positionOffset?.x ?? 0),
    basePosition.y,
    basePosition.z + (positionOffset?.z ?? 0),
  )

  return {
    guidePosition: guidePosition.toArray(),
    guideQuaternion: quaternion.toArray(),
    guideScale: [1, 1, 1],
    workerPosition: workerPosition.toArray(),
    workerQuaternion: quaternion.toArray(),
    workerScale: [1, 1, 1],
    positionMatches: vectorMatches(guidePosition, workerPosition),
    rotationMatches: true,
    scaleMatches: true,
    displayCenterLocal: displayCenterLocal.toArray(),
  }
}
