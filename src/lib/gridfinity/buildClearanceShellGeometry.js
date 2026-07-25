import * as THREE from 'three'

const _vertex = new THREE.Vector3()
const _offset = new THREE.Vector3()

/**
 * Visual-only clearance shell: each vertex moves along its averaged normal by
 * `clearanceMm`. This is not a true constant-width surface offset (no robust
 * handling of sharp creases, concave pockets, or self-intersections).
 */
export function buildClearanceShellGeometry(sourceGeometry, clearanceMm) {
  if (!sourceGeometry || clearanceMm <= 0) {
    return null
  }

  const shell = sourceGeometry.clone()
  shell.computeVertexNormals()

  const position = shell.attributes.position
  const normal = shell.attributes.normal

  if (!position || !normal || position.count === 0) {
    shell.dispose()
    return null
  }

  for (let i = 0; i < position.count; i += 1) {
    _vertex.fromBufferAttribute(position, i)
    _offset.fromBufferAttribute(normal, i).multiplyScalar(clearanceMm)
    _vertex.add(_offset)
    position.setXYZ(i, _vertex.x, _vertex.y, _vertex.z)
  }

  position.needsUpdate = true
  shell.computeBoundingBox()
  shell.computeBoundingSphere()

  return shell
}
