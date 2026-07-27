import * as THREE from 'three'

/**
 * Indexed BufferGeometry from the final Manifold mesh (authoritative topology for export/validation).
 */
export function authoritativeGeometryFromManifoldMesh({
  vertProperties,
  triVerts,
  numProp = 3,
}) {
  const positions = new THREE.BufferAttribute(
    vertProperties instanceof Float32Array
      ? vertProperties.slice()
      : new Float32Array(vertProperties),
    numProp,
  )

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setIndex(
    new THREE.BufferAttribute(
      triVerts instanceof Uint32Array ? triVerts.slice() : new Uint32Array(triVerts),
      1,
    ),
  )

  stripDerivedAttributes(geometry)
  ensureOutwardTriangleWinding(geometry)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  return geometry
}

/**
 * Non-indexed clone for flat shading in the 3D view only.
 */
export function createBooleanCutoutRenderGeometry(authoritativeGeometry) {
  const renderGeometry = authoritativeGeometry.clone().toNonIndexed()
  stripDerivedAttributes(renderGeometry)
  renderGeometry.computeVertexNormals()
  renderGeometry.computeBoundingBox()
  renderGeometry.computeBoundingSphere()
  return renderGeometry
}

export function createBooleanCutoutGeometryFromManifold(mesh) {
  const authoritativeGeometry = authoritativeGeometryFromManifoldMesh(mesh)
  const renderGeometry = createBooleanCutoutRenderGeometry(authoritativeGeometry)
  return { authoritativeGeometry, renderGeometry }
}

/** @deprecated Use createBooleanCutoutGeometryFromManifold */
export function bufferGeometryFromManifoldMesh(mesh) {
  return createBooleanCutoutGeometryFromManifold(mesh).renderGeometry
}

function stripDerivedAttributes(geometry) {
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('tangent')
  geometry.deleteAttribute('uv')
  geometry.deleteAttribute('color')
}

/**
 * Manifold meshes are closed solids; negative signed volume means inward-facing windings.
 */
function ensureOutwardTriangleWinding(geometry) {
  const volume = computeSignedVolumeMm3(geometry)
  if (!Number.isFinite(volume) || volume >= 0) {
    return
  }

  const index = geometry.getIndex()
  if (!index) {
    return
  }

  const array = index.array
  for (let i = 0; i < array.length; i += 3) {
    const tmp = array[i + 1]
    array[i + 1] = array[i + 2]
    array[i + 2] = tmp
  }
  index.needsUpdate = true
}

function computeSignedVolumeMm3(geometry) {
  const position = geometry.getAttribute('position')
  const index = geometry.getIndex()
  if (!position || !index) {
    return 0
  }

  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()

  let volume = 0

  for (let i = 0; i < index.count; i += 3) {
    readVertex(position, index.getX(i), a)
    readVertex(position, index.getX(i + 1), b)
    readVertex(position, index.getX(i + 2), c)

    volume += a.dot(b.cross(c)) / 6
  }

  return volume
}

function readVertex(position, index, target) {
  return target.fromBufferAttribute(position, index)
}

export function disposeBooleanCutoutGeometry(geometry) {
  geometry?.dispose?.()
}

export function disposeBooleanCutoutGeometryPair({ authoritativeGeometry, renderGeometry }) {
  disposeBooleanCutoutGeometry(authoritativeGeometry)
  disposeBooleanCutoutGeometry(renderGeometry)
}
