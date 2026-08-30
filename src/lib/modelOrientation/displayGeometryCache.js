import * as THREE from 'three'

/** Use original normalized geometry at or below this triangle count. */
export const DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD = 25_000

/** Target triangle count when CPU simplification is used (currently disabled). */
export const DISPLAY_GEOMETRY_SIMPLIFIED_TARGET = 10_000

/**
 * Upper bound for CPU simplification input. Set equal to full-detail threshold so
 * high-poly STLs skip SimplifyModifier entirely — progressive decimation can freeze
 * the tab for seconds on 25k–50k triangle meshes and fails on some inputs.
 */
export const DISPLAY_GEOMETRY_SIMPLIFY_MAX_INPUT = DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD

/** Skip expensive EdgesGeometry wireframes above this triangle count. */
export const DISPLAY_GEOMETRY_SKIP_EDGES_THRESHOLD = 50_000

/** @typedef {'full' | 'direct-high-poly'} DisplayGeometryStrategy */

/** @type {Map<string, { geometry: THREE.BufferGeometry, strategy: DisplayGeometryStrategy, sourceTriangleCount: number, displayTriangleCount: number, skipGuideEdges: boolean }>} */
const displayGeometryCache = new Map()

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

function buildDisplayGeometryCacheKey(modelId, meshRevision, assetId = null) {
  return `${assetId ?? modelId}:${meshRevision ?? 0}`
}

/**
 * Resolve editor display geometry with strategy metadata and optional timings.
 *
 * @returns {{
 *   geometry: THREE.BufferGeometry | null,
 *   strategy: DisplayGeometryStrategy,
 *   sourceTriangleCount: number,
 *   displayTriangleCount: number,
 *   skipGuideEdges: boolean,
 *   fromCache: boolean,
 *   indexedInitially: boolean,
 *   timings: Record<string, number>,
 * }}
 */
export function resolveDisplayGeometry(
  modelId,
  sourceGeometry,
  meshRevision = 0,
  assetId = null,
) {
  const timings = {
    ensureIndexedDurationMs: 0,
    simplifyDurationMs: 0,
    normalsDurationMs: 0,
    totalDisplayPrepDurationMs: 0,
  }

  if (!sourceGeometry) {
    return {
      geometry: null,
      strategy: 'full',
      sourceTriangleCount: 0,
      displayTriangleCount: 0,
      skipGuideEdges: false,
      fromCache: false,
      indexedInitially: false,
      timings,
    }
  }

  const cacheKey = buildDisplayGeometryCacheKey(modelId, meshRevision, assetId)
  const cached = displayGeometryCache.get(cacheKey)
  if (cached) {
    return {
      geometry: cached.geometry,
      strategy: cached.strategy,
      sourceTriangleCount: cached.sourceTriangleCount,
      displayTriangleCount: cached.displayTriangleCount,
      skipGuideEdges: cached.skipGuideEdges,
      fromCache: true,
      indexedInitially: Boolean(sourceGeometry.getIndex()),
      timings,
    }
  }

  const totalT0 = performance.now()
  const sourceTriangleCount = countGeometryTriangles(sourceGeometry)
  const indexedInitially = Boolean(sourceGeometry.getIndex())
  /** @type {DisplayGeometryStrategy} */
  const strategy =
    sourceTriangleCount <= DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD
      ? 'full'
      : 'direct-high-poly'
  const displayGeometry = sourceGeometry
  const displayTriangleCount = sourceTriangleCount
  const skipGuideEdges = sourceTriangleCount > DISPLAY_GEOMETRY_SKIP_EDGES_THRESHOLD
  timings.totalDisplayPrepDurationMs = performance.now() - totalT0

  displayGeometryCache.set(cacheKey, {
    geometry: displayGeometry,
    strategy,
    sourceTriangleCount,
    displayTriangleCount,
    skipGuideEdges,
  })

  if (displayGeometryCache.size > 24) {
    const oldestKey = displayGeometryCache.keys().next().value
    const evicted = displayGeometryCache.get(oldestKey)
    displayGeometryCache.delete(oldestKey)
  }

  return {
    geometry: displayGeometry,
    strategy,
    sourceTriangleCount,
    displayTriangleCount,
    skipGuideEdges,
    fromCache: false,
    indexedInitially,
    timings,
  }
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
  return resolveDisplayGeometry(modelId, sourceGeometry, meshRevision, assetId).geometry
}

export function clearDisplayGeometryCacheForModel(modelId) {
  for (const key of displayGeometryCache.keys()) {
    if (key.startsWith(`${modelId}:`)) {
      displayGeometryCache.delete(key)
    }
  }
}

export function detachDisplayGeometryCacheForAsset(assetId) {
  if (!assetId) {
    return
  }

  for (const key of displayGeometryCache.keys()) {
    if (key.startsWith(`${assetId}:`)) {
      displayGeometryCache.delete(key)
    }
  }
}

export function clearDisplayGeometryCache() {
  displayGeometryCache.clear()
}
