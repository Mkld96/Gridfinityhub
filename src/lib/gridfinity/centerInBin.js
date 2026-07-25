import * as THREE from 'three'

const _scratchGeometry = new THREE.BufferGeometry()

/**
 * Place the model so its axis-aligned bounding box (after rotation) is centered
 * in a bin footprint on the build plate. Bin outer size is centered at the origin on X/Z.
 */
export function computeCenteredPlacementInBin(
  geometry,
  quaternion,
  binWidthMm,
  binDepthMm,
) {
  _scratchGeometry.copy(geometry)
  _scratchGeometry.applyQuaternion(quaternion)
  _scratchGeometry.computeBoundingBox()

  const box = _scratchGeometry.boundingBox
  const modelCenter = new THREE.Vector3()
  box.getCenter(modelCenter)

  const binCenterX = 0
  const binCenterZ = 0

  return new THREE.Vector3(
    binCenterX - modelCenter.x,
    -box.min.y,
    binCenterZ - modelCenter.z,
  )
}

export function getBinFootprintMm(gridX, gridY, gridUnitMm = 42) {
  return {
    widthMm: gridX * gridUnitMm,
    depthMm: gridY * gridUnitMm,
  }
}
