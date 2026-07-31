import * as THREE from 'three'

const _size = new THREE.Vector3()

/**
 * Axis-aligned outer size of export geometry in workspace mm (Y-up).
 */
export function computeExportMeshDimensionsMm(geometry) {
  if (!geometry) {
    return null
  }

  geometry.computeBoundingBox()
  if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) {
    return null
  }

  geometry.boundingBox.getSize(_size)
  return {
    x: _size.x,
    y: _size.y,
    z: _size.z,
  }
}
