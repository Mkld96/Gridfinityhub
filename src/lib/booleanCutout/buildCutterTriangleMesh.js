import * as THREE from 'three'
import { getContentGroupPivotOffset } from '../modelOrientation/pivotPlacement.js'
import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { prepareCutterMeshFromGeometry } from './prepareCutterMeshForManifold.js'

const _vertex = new THREE.Vector3()
const _worldMatrix = new THREE.Matrix4()
const _placementMatrix = new THREE.Matrix4()
const _pivotMatrix = new THREE.Matrix4()
const _rotationMatrix = new THREE.Matrix4()

/**
 * Bake the same transform chain as UploadedModel (placementGroup → contentGroup → mesh)
 * into a temporary copy of the STL, then weld/clean for Manifold. Does not modify the upload.
 */
export function buildCutterTriangleMesh(
  geometry,
  quaternion,
  positionOffset,
  binPreview,
) {
  if (!geometry) {
    throw new Error('No model geometry to cut.')
  }

  const basePosition = resolveModelPlacement(geometry, quaternion, binPreview)
  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)

  const px = basePosition.x + (positionOffset?.x ?? 0)
  const py = basePosition.y
  const pz = basePosition.z + (positionOffset?.z ?? 0)

  _placementMatrix.makeTranslation(px, py, pz)
  _pivotMatrix.makeTranslation(pivotOffset.x, pivotOffset.y, pivotOffset.z)
  _rotationMatrix.makeRotationFromQuaternion(quaternion)

  _worldMatrix
    .copy(_placementMatrix)
    .multiply(_pivotMatrix)
    .multiply(_rotationMatrix)

  const flipWinding = _worldMatrix.determinant() < 0

  const baked = geometry.clone()
  const positions = baked.attributes.position

  for (let i = 0; i < positions.count; i += 1) {
    _vertex.fromBufferAttribute(positions, i)
    _vertex.applyMatrix4(_worldMatrix)
    positions.setXYZ(i, _vertex.x, _vertex.y, _vertex.z)
  }

  positions.needsUpdate = true

  try {
    return prepareCutterMeshFromGeometry(baked, { flipWinding })
  } finally {
    baked.dispose()
  }
}
