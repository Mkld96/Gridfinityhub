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

function buildCacheKey(modelId, viewRevision, scale = null, ignoreInternalCavities = false) {
  const shellSuffix = ignoreInternalCavities ? ':outer-shell' : ''
  if (!scale || (scale.x === 1 && scale.y === 1 && scale.z === 1)) {
    return `${modelId}:${viewRevision ?? 0}${shellSuffix}`
  }
  return `${modelId}:${viewRevision ?? 0}:${scale.x}:${scale.y}:${scale.z}${shellSuffix}`
}

function extractRawMeshFromGeometry(geometry) {
  const position = geometry.attributes.position
  const vertProperties = new Float32Array(position.array.length)
  vertProperties.set(position.array)

  const index = geometry.getIndex()
  let triVerts
  if (index) {
    triVerts = new Uint32Array(index.array.length)
    triVerts.set(index.array)
  } else {
    triVerts = new Uint32Array(position.count)
    for (let i = 0; i < position.count; i += 1) {
      triVerts[i] = i
    }
  }

  return {
    vertProperties,
    triVerts,
    triangleCount: triVerts.length / 3,
  }
}

/**
 * Weld/repair once per model orientation; reuse for placement-only changes.
 * Outer-shell mode defers voxelization to the boolean worker (main thread bakes only).
 */
export function getOrCreateNormalizedCutterMesh(
  geometry,
  quaternion,
  modelId,
  viewRevision,
  scale = null,
  { ignoreInternalCavities = false } = {},
) {
  const cacheKey = buildCacheKey(
    modelId,
    viewRevision,
    scale,
    ignoreInternalCavities,
  )
  const cached = normalizedByModelKey.get(cacheKey)
  if (cached) {
    return cached
  }

  const bakeT0 = performance.now()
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
  const bakeMs = performance.now() - bakeT0

  try {
    if (ignoreInternalCavities) {
      const raw = extractRawMeshFromGeometry(baked)
      const deferred = {
        deferOuterShell: true,
        numProp: 3,
        vertProperties: raw.vertProperties,
        triVerts: raw.triVerts,
        flipWinding,
        normalizedCacheKey: cacheKey,
        diagnostics: {
          ignoreInternalCavities: true,
          deferOuterShell: true,
          sourceTriangleCount: raw.triangleCount,
          mainThreadBakeMs: bakeMs,
          thread: 'main',
        },
      }
      normalizedByModelKey.set(cacheKey, deferred)
      return deferred
    }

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
    deferOuterShell: normalized.deferOuterShell === true,
    flipWinding: normalized.flipWinding ?? false,
    normalizedCacheKey: normalized.normalizedCacheKey ?? null,
  }
}
