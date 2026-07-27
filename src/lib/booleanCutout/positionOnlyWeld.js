import * as THREE from 'three'

const _size = new THREE.Vector3()

/**
 * Clone with only the position attribute (and index if present). Drops per-face normals, UVs, etc.
 */
export function extractPositionOnlyGeometry(sourceGeometry) {
  const position = sourceGeometry.attributes.position
  if (!position) {
    throw new Error('Geometry has no position attribute.')
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', position.clone())

  if (sourceGeometry.index) {
    geometry.setIndex(sourceGeometry.index.clone())
  }

  return geometry
}

/**
 * Deterministic position-only weld: quantize coordinates, share indices, ignore all other attributes.
 */
export function weldMeshByPositionOnly(geometry, tolerance) {
  const positions = geometry.attributes.position
  const originalVertexCount = positions.count

  if (originalVertexCount === 0) {
    throw new Error('Geometry has no vertices.')
  }

  const safeTolerance = Math.max(tolerance, Number.EPSILON)
  const indexCount = geometry.index ? geometry.index.count : originalVertexCount

  const hashToIndex = new Map()
  const weldedCoords = []

  const triVerts = new Uint32Array(indexCount)

  for (let i = 0; i < indexCount; i += 1) {
    const positionIndex = geometry.index ? geometry.index.getX(i) : i
    triVerts[i] = weldCorner(positions, positionIndex, safeTolerance, hashToIndex, weldedCoords)
  }

  const weldedVertexCount = weldedCoords.length / 3

  return {
    vertProperties: new Float32Array(weldedCoords),
    triVerts,
    weldedVertexCount,
    originalVertexCount,
  }
}

export function computeBoundingBoxDiagonal(geometry) {
  if (!geometry.boundingBox) {
    geometry.computeBoundingBox()
  }
  geometry.boundingBox.getSize(_size)
  const diagonal = _size.length()
  return Number.isFinite(diagonal) && diagonal > 0 ? diagonal : 1
}

/**
 * Tolerance ladder from conservative to safe upper bound (does not collapse thin features aggressively).
 */
export function buildWeldToleranceCandidates(boundingBoxDiagonal) {
  const diagonal = Math.max(boundingBoxDiagonal, 1e-3)
  const upperCap = Math.min(diagonal * 1e-4, 0.05)

  const raw = [
    Math.max(1e-5, diagonal * 1e-7),
    Math.max(1e-5, diagonal * 1e-6),
    Math.max(1e-5, diagonal * 1e-5),
    diagonal * 1e-4,
  ]

  const unique = [...new Set(raw.map((t) => roundTolerance(t)))]
    .filter((t) => t >= 1e-5 && t <= upperCap + 1e-12)
    .sort((a, b) => a - b)

  return unique.length > 0 ? unique : [Math.max(1e-5, Math.min(upperCap, 1e-4))]
}

function roundTolerance(t) {
  return Math.round(t * 1e9) / 1e9
}

function weldCorner(positions, positionIndex, tolerance, hashToIndex, weldedCoords) {
  const x = positions.getX(positionIndex)
  const y = positions.getY(positionIndex)
  const z = positions.getZ(positionIndex)

  const key = quantizePositionKey(x, y, z, tolerance)
  const existing = hashToIndex.get(key)
  if (existing !== undefined) {
    return existing
  }

  const weldedIndex = weldedCoords.length / 3
  weldedCoords.push(x, y, z)
  hashToIndex.set(key, weldedIndex)
  return weldedIndex
}

function quantizePositionKey(x, y, z, tolerance) {
  const halfTolerance = tolerance * 0.5
  const exponent = Math.log10(1 / tolerance)
  const hashMultiplier = 10 ** exponent
  const hashAdditive = halfTolerance * hashMultiplier

  const qx = ~~(x * hashMultiplier + hashAdditive)
  const qy = ~~(y * hashMultiplier + hashAdditive)
  const qz = ~~(z * hashMultiplier + hashAdditive)

  return `${qx},${qy},${qz}`
}
