import * as THREE from 'three'

/**
 * All unique 90° rotations (XYZ), used to search for a stable build-plate pose.
 */
export function generateQuarterTurnRotations() {
  const seen = new Set()
  /** @type {THREE.Quaternion[]} */
  const rotations = []
  const euler = new THREE.Euler()
  const quat = new THREE.Quaternion()

  for (let xi = 0; xi < 4; xi++) {
    for (let yi = 0; yi < 4; yi++) {
      for (let zi = 0; zi < 4; zi++) {
        euler.set(
          xi * (Math.PI / 2),
          yi * (Math.PI / 2),
          zi * (Math.PI / 2),
          'XYZ',
        )
        quat.setFromEuler(euler)
        const key = quat
          .toArray()
          .map((value) => value.toFixed(4))
          .join(',')
        if (!seen.has(key)) {
          seen.add(key)
          rotations.push(quat.clone())
        }
      }
    }
  }

  return rotations
}
