import * as THREE from 'three'
import { generateQuarterTurnRotations } from './quarterTurnRotations.js'
import {
  getAxisAlignedBoxSize,
  getDownwardFacingArea,
} from './transformMath.js'

/**
 * Picks a 90° rotation so the largest downward-facing surface area points at the
 * build plate. Does not modify `geometry`.
 */
export function computeAutoOrientationQuaternion(geometry) {
  const candidates = generateQuarterTurnRotations()

  let bestQuaternion = new THREE.Quaternion()
  let bestScore = -Infinity

  for (const quaternion of candidates) {
    const score = scoreBottomCandidate(geometry, quaternion)
    if (score > bestScore) {
      bestScore = score
      bestQuaternion = quaternion
    }
  }

  return bestQuaternion
}

function scoreBottomCandidate(geometry, quaternion) {
  const downwardArea = getDownwardFacingArea(geometry, quaternion)
  const { height, footprint } = getAxisAlignedBoxSize(geometry, quaternion)

  return downwardArea * 1000 - height + footprint * 0.01
}
