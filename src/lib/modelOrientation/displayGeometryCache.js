import * as THREE from 'three'
import { SimplifyModifier } from 'three/examples/jsm/modifiers/SimplifyModifier.js'

/** Use original normalized geometry at or below this triangle count. */
export const DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD = 25_000

/** Target triangle count for simplified editor display meshes. */
export const DISPLAY_GEOMETRY_SIMPLIFIED_TARGET = 10_000

/** @type {Map<string, THREE.BufferGeometry>} */
const displayGeometryCache = new Map()

const simplifyModifier = new SimplifyModifier()

export function countGeometryTriangles(geometry) {
  if (!geometry?.attributes?.position) {
    return 0
  }
  const index = geometry.getIndex()
  if (index) {
    return Math.floor(index.count / 3)
  }
  return Math.floor(geometry.attributes.position.count / 3)
}

function buildDisplayGeometryCacheKey(modelId, meshRevision, geometry, assetId = null) {
  return `${assetId ?? modelId}:${meshRevision ?? 0}:${geometry?.uuid ?? 'none'}`
}

function ensureIndexedGeometry(sourceGeometry) {
  if (sourceGeometry.getIndex()) {
    return sourceGeometry.clone()
  }

  const geometry = sourceGeometry.clone()
  geometry.computeVertexNormals()
  return geometry.toNonIndexed()
}

function createSimplifiedDisplayGeometry(sourceGeometry, targetTriangles) {
  const triangleCount = countGeometryTriangles(sourceGeometry)
  if (triangleCount <= targetTriangles) {
    return sourceGeometry.clone()
  }

  const working = ensureIndexedGeometry(sourceGeometry)
  const removeCount = Math.max(0, countGeometryTriangles(working) - targetTriangles)

  try {
    const simplified = simplifyModifier.modify(working, removeCount)
    working.dispose()
    simplified.computeVertexNormals()
    return simplified
  } catch {
    working.dispose()
    return createBoundingDisplayProxy(sourceGeometry)
  }
}

function createBoundingDisplayProxy(sourceGeometry) {
  sourceGeometry.computeBoundingBox()
  const box = sourceGeometry.boundingBox
  if (!box) {
    return new THREE.BoxGeometry(10, 10, 10)
  }

  const size = new THREE.Vector3()
  box.getSize(size)
  const center = new THREE.Vector3()
  box.getCenter(center)

  const proxy = new THREE.BoxGeometry(
    Math.max(size.x, 0.1),
    Math.max(size.y, 0.1),
    Math.max(size.z, 0.1),
  )
  proxy.translate(center.x, center.y, center.z)
  return proxy
}

/**
 * Editor-only display geometry for cutter guides. Never used for export.
 */
export function getDisplayGeometry(
  modelId,
  sourceGeometry,
  meshRevision = 0,
  assetId = null,
) {
  if (!sourceGeometry) {
    return null
  }

  const cacheKey = buildDisplayGeometryCacheKey(
    modelId,
    meshRevision,
    sourceGeometry,
    assetId,
  )
  const cached = displayGeometryCache.get(cacheKey)
  if (cached) {
    return cached
  }

  const triangleCount = countGeometryTriangles(sourceGeometry)
  let displayGeometry

  if (triangleCount <= DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD) {
    displayGeometry = sourceGeometry
  } else if (triangleCount <= DISPLAY_GEOMETRY_SIMPLIFIED_TARGET * 2) {
    displayGeometry = sourceGeometry.clone()
  } else {
    displayGeometry = createSimplifiedDisplayGeometry(
      sourceGeometry,
      DISPLAY_GEOMETRY_SIMPLIFIED_TARGET,
    )
  }

  displayGeometryCache.set(cacheKey, displayGeometry)

  if (displayGeometryCache.size > 24) {
    const oldestKey = displayGeometryCache.keys().next().value
    const evicted = displayGeometryCache.get(oldestKey)
    displayGeometryCache.delete(oldestKey)
    if (evicted && evicted !== sourceGeometry) {
      evicted.dispose()
    }
  }

  return displayGeometry
}

export function clearDisplayGeometryCacheForModel(modelId) {
  for (const [key, geometry] of displayGeometryCache.entries()) {
    if (key.startsWith(`${modelId}:`)) {
      displayGeometryCache.delete(key)
      geometry.dispose()
    }
  }
}

/**
 * Detach cached display meshes for a shared asset.
 * Does not dispose the source geometry itself.
 */
export function detachDisplayGeometryCacheForAsset(assetId, sourceGeometry = null) {
  if (!assetId) {
    return
  }

  for (const [key, geometry] of displayGeometryCache.entries()) {
    if (!key.startsWith(`${assetId}:`)) {
      continue
    }
    displayGeometryCache.delete(key)
    if (geometry && geometry !== sourceGeometry) {
      geometry.dispose()
    }
  }
}

export function clearDisplayGeometryCache() {
  for (const geometry of displayGeometryCache.values()) {
    geometry.dispose()
  }
  displayGeometryCache.clear()
}
