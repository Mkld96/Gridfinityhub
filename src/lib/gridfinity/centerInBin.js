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
  {
    baseHeightMm = 0,
    wallHeightMm = 0,
    objectRecessMm = 0,
  } = {},
) {
  _scratchGeometry.copy(geometry)
  _scratchGeometry.applyQuaternion(quaternion)
  _scratchGeometry.computeBoundingBox()

  const box = _scratchGeometry.boundingBox
  const modelCenter = new THREE.Vector3()
  box.getCenter(modelCenter)

  const binCenterX = 0
  const binCenterZ = 0

  const binTopY = baseHeightMm + wallHeightMm
  const binFloorY = baseHeightMm
  let positionY = binTopY - box.min.y - objectRecessMm
  const objectBottomY = positionY + box.min.y

  if (objectBottomY < binFloorY) {
    positionY = binFloorY - box.min.y
  }

  return new THREE.Vector3(
    binCenterX - modelCenter.x,
    positionY,
    binCenterZ - modelCenter.z,
  )
}

export function getBinFootprintMm(gridX, gridY, gridUnitMm = 42) {
  return {
    widthMm: gridX * gridUnitMm,
    depthMm: gridY * gridUnitMm,
  }
}
