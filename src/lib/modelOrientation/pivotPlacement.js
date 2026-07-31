import * as THREE from 'three'

const _scratchGeometry = new THREE.BufferGeometry()
const _vertex = new THREE.Vector3()

export function getGeometryLocalCenter(geometry) {
  geometry.computeBoundingBox()
  const center = new THREE.Vector3()
  geometry.boundingBox.getCenter(center)
  return center
}

/**
 * Center of the axis-aligned bounds after applying `quaternion` to geometry (world axes).
 */
export function getOrientedBoundingBoxCenter(geometry, quaternion) {
  _scratchGeometry.copy(geometry)
  _scratchGeometry.applyQuaternion(quaternion)
  _scratchGeometry.computeBoundingBox()
  const center = new THREE.Vector3()
  _scratchGeometry.boundingBox.getCenter(center)
  return center
}

/**
 * contentGroup.position: centers the visible oriented mesh on placementGroup X/Z.
 * Matches Three.js world offset `R * v + pivotOffset` (not `R * (v + localCenter)`).
 */
export function getContentGroupPivotOffset(geometry, quaternion) {
  const orientedCenter = getOrientedBoundingBoxCenter(geometry, quaternion)
  return new THREE.Vector3(-orientedCenter.x, 0, -orientedCenter.z)
}

/**
 * Oriented bounding-box center in placementGroup local space (for gizmo anchoring).
 */
export function computeObjectDisplayCenterLocal(geometry, quaternion, pivotOffset) {
  const orientedCenter = getOrientedBoundingBoxCenter(geometry, quaternion)
  return orientedCenter.add(pivotOffset)
}

/** Minimum Y of `R * v + pivotOffset` in placementGroup space. */
export function getPivotAdjustedMinY(geometry, quaternion, pivotOffset) {
  const positions = geometry.attributes.position
  if (!positions || positions.count === 0) {
    return 0
  }

  let minY = Infinity
  for (let i = 0; i < positions.count; i += 1) {
    _vertex.fromBufferAttribute(positions, i)
    _vertex.applyQuaternion(quaternion)
    _vertex.add(pivotOffset)
    if (_vertex.y < minY) {
      minY = _vertex.y
    }
  }

  return Number.isFinite(minY) ? minY : 0
}

/**
 * World AABB for placementGroup at `placement` with contentGroup (pivotOffset, quaternion).
 */
export function computeContentWorldBoundingBox(
  geometry,
  quaternion,
  pivotOffset,
  placement,
) {
  const positions = geometry.attributes.position
  const box = new THREE.Box3()

  if (!positions || positions.count === 0) {
    return box
  }

  const place =
    placement instanceof THREE.Vector3
      ? placement
      : new THREE.Vector3(placement.x, placement.y, placement.z)

  for (let i = 0; i < positions.count; i += 1) {
    _vertex.fromBufferAttribute(positions, i)
    _vertex.applyQuaternion(quaternion)
    _vertex.add(pivotOffset)
    _vertex.add(place)
    box.expandByPoint(_vertex)
  }

  return box
}

/** @deprecated use computeContentWorldBoundingBox */
export function computePivotWorldBoundingBox(
  geometry,
  quaternion,
  localCenter,
  placement,
) {
  const orientedCenter = localCenter.clone().applyQuaternion(quaternion)
  const pivotOffset = new THREE.Vector3(
    -orientedCenter.x,
    0,
    -orientedCenter.z,
  )
  return computeContentWorldBoundingBox(
    geometry,
    quaternion,
    pivotOffset,
    placement,
  )
}
