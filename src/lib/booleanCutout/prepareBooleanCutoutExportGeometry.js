import * as THREE from 'three'

const _center = new THREE.Vector3()
const _size = new THREE.Vector3()
const _testYUp = new THREE.Vector3(0, 1, 0)

/** App scene is Y-up; slicers expect Z-up. Maps world +Y → export +Z. */
const Y_UP_TO_Z_UP_MATRIX = new THREE.Matrix4().makeRotationX(Math.PI / 2)

const PLATE_EPSILON_MM = 0.02

/**
 * Clone authoritative geometry, convert Y-up → Z-up once, place on slicer bed.
 * Does not modify preview/render geometry.
 */
export function prepareBooleanCutoutExportGeometry(sourceGeometry) {
  const exportGeometry = sourceGeometry.clone()
  stripRenderOnlyAttributes(exportGeometry)

  assertFinitePositions(exportGeometry)

  if (!isYUpToZUpRotationCorrect(Y_UP_TO_Z_UP_MATRIX)) {
    exportGeometry.dispose()
    throw new Error('Export axis conversion matrix is misconfigured.')
  }

  exportGeometry.applyMatrix4(Y_UP_TO_Z_UP_MATRIX)

  placeOnSlicerBuildPlate(exportGeometry)
  validateExportOrientation(exportGeometry)

  exportGeometry.computeBoundingSphere()

  return exportGeometry
}

function isYUpToZUpRotationCorrect(matrix) {
  _testYUp.set(0, 1, 0)
  _testYUp.applyMatrix4(matrix)
  return _testYUp.z > 0.99 && Math.abs(_testYUp.y) < 0.01
}

function placeOnSlicerBuildPlate(geometry) {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box || box.isEmpty()) {
    throw new Error('Export geometry has an empty bounding box after axis conversion.')
  }

  box.getCenter(_center)
  geometry.translate(-_center.x, -_center.y, -box.min.z)

  geometry.computeBoundingBox()
}

function validateExportOrientation(geometry) {
  assertFinitePositions(geometry)

  geometry.computeBoundingBox()
  const box = geometry.boundingBox
  if (!box || box.isEmpty()) {
    throw new Error('Export orientation validation failed: empty bounds.')
  }

  box.getSize(_size)
  if (
    !Number.isFinite(_size.x) ||
    !Number.isFinite(_size.y) ||
    !Number.isFinite(_size.z) ||
    _size.x <= 0 ||
    _size.y <= 0 ||
    _size.z <= 0
  ) {
    throw new Error('Export orientation validation failed: invalid dimensions.')
  }

  if (box.min.z < -PLATE_EPSILON_MM || box.min.z > PLATE_EPSILON_MM) {
    throw new Error(
      `Export orientation validation failed: minZ=${box.min.z.toFixed(3)} (expected ~0).`,
    )
  }

  if (box.max.z <= box.min.z) {
    throw new Error('Export orientation validation failed: lip is not above the build plate.')
  }
}

function stripRenderOnlyAttributes(geometry) {
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('tangent')
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('color')
}

function assertFinitePositions(geometry) {
  const position = geometry.getAttribute('position')
  if (!position) {
    throw new Error('Export geometry is missing positions.')
  }

  for (let i = 0; i < position.count * 3; i += 1) {
    const value = position.array[i]
    if (!Number.isFinite(value)) {
      throw new Error('Export geometry contains non-finite coordinates.')
    }
  }
}

export function countGeometryTriangles(geometry) {
  const index = geometry.getIndex()
  if (index) {
    return index.count / 3
  }
  const position = geometry.getAttribute('position')
  return position ? position.count / 3 : 0
}
