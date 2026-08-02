import { prepareCutterMeshFromGeometry } from './prepareCutterMeshForManifold.js'
import { getContentGroupPivotOffset } from '../modelOrientation/pivotPlacement.js'
import * as THREE from 'three'

const _vertex = new THREE.Vector3()
const _rotationMatrix = new THREE.Matrix4()
const _pivotMatrix = new THREE.Matrix4()
const _localMatrix = new THREE.Matrix4()

/** @type {Map<string, { numProp, vertProperties, triVerts, diagnostics }>} */
const normalizedByModelKey = new Map()

/**
 * Exact cutter preparation cache only (Manifold weld/repair path).
 * Do not use for editor display geometry — see displayCutterGeometry.js.
 */

export function clearNormalizedCutterCacheForModel(modelId) {
  if (!modelId) {
    return
  }
  for (const key of normalizedByModelKey.keys()) {
    if (key.startsWith(`${modelId}:`)) {
      normalizedByModelKey.delete(key)
    }
  }
}

export function clearNormalizedCutterCache() {
  normalizedByModelKey.clear()
}

export function hasNormalizedCutterCache(modelId, viewRevision = 0, scale = null) {
  return normalizedByModelKey.has(buildCacheKey(modelId, viewRevision, scale))
}

/** Read cached strict cutter without triggering preparation. */
export function peekNormalizedCutterMesh(
  modelId,
  viewRevision = 0,
  scale = null,
) {
  return normalizedByModelKey.get(buildCacheKey(modelId, viewRevision, scale)) ?? null
}

const _scaleMatrix = new THREE.Matrix4()

function buildCacheKey(modelId, viewRevision, scale = null) {
  if (!scale || (scale.x === 1 && scale.y === 1 && scale.z === 1)) {
    return `${modelId}:${viewRevision ?? 0}`
  }
  return `${modelId}:${viewRevision ?? 0}:${scale.x}:${scale.y}:${scale.z}`
}

/**
 * Weld/repair once per model orientation; reuse for placement-only changes.
 */
export function getOrCreateNormalizedCutterMesh(
  geometry,
  quaternion,
  modelId,
  viewRevision,
  scale = null,
) {
  const cacheKey = buildCacheKey(modelId, viewRevision, scale)
  const cached = normalizedByModelKey.get(cacheKey)
  if (cached) {
    return cached
  }

  const pivotOffset = getContentGroupPivotOffset(geometry, quaternion)
  _pivotMatrix.makeTranslation(pivotOffset.x, pivotOffset.y, pivotOffset.z)
  _rotationMatrix.makeRotationFromQuaternion(quaternion)
  _localMatrix.copy(_pivotMatrix).multiply(_rotationMatrix)

  const sx = scale?.x ?? 1
  const sy = scale?.y ?? 1
  const sz = scale?.z ?? 1
  if (sx !== 1 || sy !== 1 || sz !== 1) {
    _scaleMatrix.makeScale(sx, sy, sz)
    _localMatrix.multiply(_scaleMatrix)
  }

  const flipWinding = _localMatrix.determinant() < 0
  const baked = geometry.clone()
  const positions = baked.attributes.position

  for (let i = 0; i < positions.count; i += 1) {
    _vertex.fromBufferAttribute(positions, i)
    _vertex.applyMatrix4(_localMatrix)
    positions.setXYZ(i, _vertex.x, _vertex.y, _vertex.z)
  }
  positions.needsUpdate = true

  try {
    const prepared = prepareCutterMeshFromGeometry(baked, { flipWinding })
    normalizedByModelKey.set(cacheKey, prepared)
    return prepared
  } finally {
    baked.dispose()
  }
}

const _placementMatrix = new THREE.Matrix4()
const _translation = new THREE.Vector3()

/**
 * Apply placement translation to cached normalized cutter (copy — cache stays immutable).
 */
export function buildCutterFromNormalized(normalized, placementX, placementY, placementZ) {
  _translation.set(placementX, placementY, placementZ)
  _placementMatrix.makeTranslation(_translation.x, _translation.y, _translation.z)

  const source = normalized.vertProperties
  const vertProperties = new Float32Array(source.length)

  for (let i = 0; i < source.length; i += 3) {
    _vertex.set(source[i], source[i + 1], source[i + 2])
    _vertex.applyMatrix4(_placementMatrix)
    vertProperties[i] = _vertex.x
    vertProperties[i + 1] = _vertex.y
    vertProperties[i + 2] = _vertex.z
  }

  return {
    numProp: normalized.numProp ?? 3,
    vertProperties,
    triVerts: normalized.triVerts.slice(),
    diagnostics: normalized.diagnostics ?? null,
  }
}
