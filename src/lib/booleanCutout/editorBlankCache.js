import { buildBlankBodyCacheKey } from './blankBodyCacheKey.js'
import { createBooleanCutoutGeometryFromManifold } from './manifoldToThreeGeometry.js'
import {
  cancelActiveBlankGeneration,
  generateGridfinityBlankOnly,
  isBlankGenerationCancelledError,
} from './generateBooleanCutout.js'

const MAX_CACHE_ENTRIES = 12

/** @type {Map<string, import('three').BufferGeometry>} */
const renderGeometryCache = new Map()

/** @type {Map<string, Promise<{ renderGeometry: import('three').BufferGeometry, cacheHit: boolean, cacheKey: string }>>} */
const pendingBuilds = new Map()

function evictOldestEntry() {
  if (renderGeometryCache.size <= MAX_CACHE_ENTRIES) {
    return
  }
  const oldestKey = renderGeometryCache.keys().next().value
  const evicted = renderGeometryCache.get(oldestKey)
  renderGeometryCache.delete(oldestKey)
  evicted?.dispose?.()
}

/**
 * Fetch cached real Gridfinity blank render geometry for editor display.
 * Uses the same worker blank builder as export (no cutters).
 */
/**
 * Synchronous cache read — returns cached blank geometry without starting a build.
 */
export function peekEditorBlankRenderGeometry(block) {
  const cacheKey = buildBlankBodyCacheKey(block)
  if (!cacheKey) {
    return null
  }
  return renderGeometryCache.get(cacheKey) ?? null
}

export async function getEditorBlankRenderGeometry(block) {
  const cacheKey = buildBlankBodyCacheKey(block)
  if (!cacheKey) {
    throw new Error('Invalid Gridfinity blank block params.')
  }

  const cached = renderGeometryCache.get(cacheKey)
  if (cached) {
    return { renderGeometry: cached, cacheHit: true, cacheKey }
  }

  const pending = pendingBuilds.get(cacheKey)
  if (pending) {
    return pending
  }

  const buildPromise = generateGridfinityBlankOnly({ block })
    .then(({ mesh, blankDiagnostics }) => {
      const { renderGeometry } = createBooleanCutoutGeometryFromManifold(mesh)
      renderGeometryCache.set(cacheKey, renderGeometry)
      evictOldestEntry()
      pendingBuilds.delete(cacheKey)
      return {
        renderGeometry,
        cacheHit: false,
        cacheKey,
        blankDiagnostics,
      }
    })
    .catch((error) => {
      pendingBuilds.delete(cacheKey)
      throw error
    })

  pendingBuilds.set(cacheKey, buildPromise)
  return buildPromise
}

export function clearEditorBlankCache() {
  for (const geometry of renderGeometryCache.values()) {
    geometry?.dispose?.()
  }
  renderGeometryCache.clear()
  pendingBuilds.clear()
  cancelActiveBlankGeneration('cache-cleared')
}

export function getEditorBlankCacheSize() {
  return renderGeometryCache.size
}

export { isBlankGenerationCancelledError }
