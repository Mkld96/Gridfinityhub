import * as THREE from 'three'
import {
  computeContentWorldBoundingBox,
  getContentGroupPivotOffset,
  getPivotAdjustedMinY,
} from './pivotPlacement.js'

const _scratchGeometry = new THREE.BufferGeometry()
const _size = new THREE.Vector3()
const _vA = new THREE.Vector3()
const _vB = new THREE.Vector3()
const _vC = new THREE.Vector3()
const _edge1 = new THREE.Vector3()
const _edge2 = new THREE.Vector3()
const _faceNormal = new THREE.Vector3()

export function getAxisAlignedBoxSize(geometry, quaternion) {
  const dimensions = getAxisAlignedDimensions(geometry, quaternion)
  return {
    height: dimensions.y,
    footprint: dimensions.x * dimensions.z,
  }
}

export function getAxisAlignedDimensions(geometry, quaternion) {
  _scratchGeometry.copy(geometry)
  _scratchGeometry.applyQuaternion(quaternion)
  _scratchGeometry.computeBoundingBox()
  _scratchGeometry.boundingBox.getSize(_size)
  return {
    x: _size.x,
    y: _size.y,
    z: _size.z,
  }
}

/**
 * Area of triangle faces whose normals point downward after applying `quaternion`.
 */
export function getDownwardFacingArea(geometry, quaternion, normalThreshold = 0.85) {
  const positions = geometry.getAttribute('position')
  if (!positions) {
    return 0
  }

  let downwardArea = 0

  for (let i = 0; i < positions.count; i += 3) {
    _vA.fromBufferAttribute(positions, i)
    _vB.fromBufferAttribute(positions, i + 1)
    _vC.fromBufferAttribute(positions, i + 2)

    _edge1.subVectors(_vB, _vA)
    _edge2.subVectors(_vC, _vA)
    _faceNormal.crossVectors(_edge1, _edge2)

    const doubleArea = _faceNormal.length()
    if (doubleArea === 0) {
      continue
    }

    _faceNormal.divideScalar(doubleArea)
    _faceNormal.applyQuaternion(quaternion)

    if (_faceNormal.y < -normalThreshold) {
      downwardArea += doubleArea * 0.5
    }
  }

  return downwardArea
}

export function computePlacementPosition(geometry, quaternion) {
  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  const pivotMinY = getPivotAdjustedMinY(geometry, quaternion, pivotOffset)

  return new THREE.Vector3(0, -pivotMinY, 0)
}

export function computeWorldBoundingBox(geometry, quaternion, position) {
  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  const placement =
    position instanceof THREE.Vector3
      ? position
      : new THREE.Vector3(position.x, position.y, position.z)
  return computeContentWorldBoundingBox(
    geometry,
    quaternion,
    pivotOffset,
    placement,
  )
}
