import * as THREE from 'three'
import { getClearanceShellGeometry } from '../gridfinity/buildClearanceShellGeometry.js'
import { getContentGroupPivotOffset } from '../modelOrientation/pivotPlacement.js'
import {
  hasNormalizedCutterCache,
  peekNormalizedCutterMesh,
} from './normalizedCutterCache.js'
import { authoritativeGeometryFromManifoldMesh } from './manifoldToThreeGeometry.js'
import { buildVoxelClosedProxy } from './voxelClosedProxy.js'
import { buildTolerantDisplayProxyGeometry } from './tolerantDisplayProxy.js'
import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import {
  buildWeldToleranceCandidates,
  computeBoundingBoxDiagonal,
  extractPositionOnlyGeometry,
  weldMeshByPositionOnly,
} from './positionOnlyWeld.js'
import { detectBoundaryLoops } from './boundaryLoopAnalysis.js'
import { recordDisplayCutterGeometryBuild } from '../performance/editorRenderPerf.js'
import { diagnosticsEnabled } from '../diagnostics/gridfinityDiagnostics.js'

/** @type {Map<string, ClosedDisplayCutoutProxyEntry>} */
const closedProxyCache = new Map()

const loggedGuideKeys = new Set()
const loggedProxyKeys = new Set()

const MAX_CACHE_ENTRIES = 24

const _vertex = new THREE.Vector3()
const _rotationMatrix = new THREE.Matrix4()
const _pivotMatrix = new THREE.Matrix4()
const _localMatrix = new THREE.Matrix4()
const _scaleMatrix = new THREE.Matrix4()

/**
 * @typedef {'cached-exact' | 'normalized-worker' | 'lightweight-repair' | 'voxel-fallback' | 'unavailable'} DisplayProxySource
 * @typedef {'ready' | 'failed' | 'not-requested'} ProxyStatus
 *
 * @typedef {{
 *   geometry: THREE.BufferGeometry | null,
 *   edgesGeometry: THREE.BufferGeometry | null,
 *   source: DisplayProxySource,
 *   displayProxySource: DisplayProxySource,
 *   watertight: boolean,
 *   unavailable: boolean,
 *   warning: string | null,
 *   triangleCount: number,
 *   exactCutterStatus: ProxyStatus,
 *   displayProxyStatus: ProxyStatus,
 *   sourceTriangleCount: number,
 *   proxyTriangleCount: number,
 *   boundaryLoopCount: number,
 *   buildMs: number,
 * }} ClosedDisplayCutoutProxyEntry
 */

function buildCacheKey(modelId, viewRevision, clearanceMm, scale) {
  const sx = scale?.x ?? 1
  const sy = scale?.y ?? 1
  const sz = scale?.z ?? 1
  return `${modelId}:${viewRevision ?? 0}:${clearanceMm ?? 0}:${sx}:${sy}:${sz}`
}

function countTriangles(geometry) {
  if (!geometry?.attributes?.position) {
    return 0
  }
  const index = geometry.getIndex()
  if (index) {
    return Math.floor(index.count / 3)
  }
  return Math.floor(geometry.attributes.position.count / 3)
}

function evictOldestEntry() {
  if (closedProxyCache.size <= MAX_CACHE_ENTRIES) {
    return
  }
  const oldestKey = closedProxyCache.keys().next().value
  const evicted = closedProxyCache.get(oldestKey)
  closedProxyCache.delete(oldestKey)
  evicted?.geometry?.dispose?.()
  evicted?.edgesGeometry?.dispose?.()
}

function bakeLocalSourceGeometry(sourceGeometry, rotation, scale = null) {
  const pivotOffset = getContentGroupPivotOffset(sourceGeometry, rotation)
  _pivotMatrix.makeTranslation(pivotOffset.x, pivotOffset.y, pivotOffset.z)
  _rotationMatrix.makeRotationFromQuaternion(rotation)
  _localMatrix.copy(_pivotMatrix).multiply(_rotationMatrix)

  const sx = scale?.x ?? 1
  const sy = scale?.y ?? 1
  const sz = scale?.z ?? 1
  if (sx !== 1 || sy !== 1 || sz !== 1) {
    _scaleMatrix.makeScale(sx, sy, sz)
    _localMatrix.multiply(_scaleMatrix)
  }

  const baked = sourceGeometry.clone()
  const positions = baked.attributes.position
  if (!positions || positions.count === 0) {
    baked.dispose()
    throw new Error('Source geometry has no vertices.')
  }

  for (let i = 0; i < positions.count; i += 1) {
    _vertex.fromBufferAttribute(positions, i)
    _vertex.applyMatrix4(_localMatrix)
    positions.setXYZ(i, _vertex.x, _vertex.y, _vertex.z)
  }
  positions.needsUpdate = true
  baked.computeVertexNormals()
  baked.computeBoundingBox()
  baked.computeBoundingSphere()
  return baked
}

function createEdgesGeometry(geometry) {
  try {
    return new THREE.EdgesGeometry(geometry, 25)
  } catch {
    return null
  }
}

function finalizeProxyEntry(entry, cacheKey, cacheHit = false) {
  if (!cacheHit) {
    recordDisplayCutterGeometryBuild()
  }
  return {
    ...entry,
    triangleCount: countTriangles(entry.geometry),
    proxyTriangleCount: countTriangles(entry.geometry),
    cacheHit,
    cacheKey,
  }
}

function logGuideDiagnostics({ modelId, assetId, doubleSided }) {
  const key = `${assetId ?? modelId}:guide`
  if (loggedGuideKeys.has(key) || !diagnosticsEnabled) {
    return
  }
  loggedGuideKeys.add(key)
  console.info('[display-guide]', {
    objectId: modelId,
    assetId: assetId ?? null,
    sourceGeometry: true,
    material: 'blue-guide',
    doubleSided,
  })
}

function logDisplayProxyEvent(event, payload) {
  const key = `${payload.objectId ?? 'unknown'}:${event}:${payload.displayProxySource ?? payload.source ?? 'none'}`
  if (loggedProxyKeys.has(key) || !diagnosticsEnabled) {
    return
  }
  loggedProxyKeys.add(key)
  console.info(`[display-proxy] ${event}`, payload)
}

function logProxyDiagnostics(entry, { modelId, assetId, buildMs = 0 }) {
  logDisplayProxyEvent(
    entry.unavailable ? 'unavailable' : `${entry.displayProxySource}-succeeded`,
    {
      objectId: modelId,
      assetId: assetId ?? null,
      exactCutterStatus: entry.exactCutterStatus,
      displayProxyStatus: entry.displayProxyStatus,
      displayProxySource: entry.displayProxySource,
      sourceTriangleCount: entry.sourceTriangleCount,
      proxyTriangleCount: entry.proxyTriangleCount,
      boundaryLoopCount: entry.boundaryLoopCount,
      buildMs,
      warning: entry.warning,
    },
  )
}

function normalizedBuffersToGeometry(normalized) {
  const authoritative = authoritativeGeometryFromManifoldMesh(normalized)
  const geometry = authoritative.clone().toNonIndexed()
  authoritative.dispose()
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

function tryCachedExactNormalizedProxy(modelId, viewRevision, scale) {
  const cached = peekNormalizedCutterMesh(modelId, viewRevision, scale)
  if (!cached) {
    return null
  }

  const geometry = normalizedBuffersToGeometry(cached)
  return {
    geometry,
    edgesGeometry: createEdgesGeometry(geometry),
    source: 'cached-exact',
    displayProxySource: 'cached-exact',
    watertight: true,
    unavailable: false,
    warning: null,
    exactCutterStatus: 'ready',
    displayProxyStatus: 'ready',
    sourceTriangleCount: cached.diagnostics?.triangleCount ?? countTriangles(geometry),
    proxyTriangleCount: countTriangles(geometry),
    boundaryLoopCount: 0,
    buildMs: 0,
  }
}

function countSourceOpenBoundaryLoops(bakedGeometry) {
  const positionOnly = extractPositionOnlyGeometry(bakedGeometry)
  try {
    const diagonal = computeBoundingBoxDiagonal(positionOnly)
    const tolerance = buildWeldToleranceCandidates(diagonal)[0]
    const welded = weldMeshByPositionOnly(positionOnly, tolerance)
    const loops = detectBoundaryLoops(welded.vertProperties, welded.triVerts).loops.length
    const edges = analyzeTriangleMeshEdges(welded.triVerts)
    return {
      boundaryLoopCount: loops,
      boundaryEdgeCount: edges.boundaryEdgeCount,
    }
  } finally {
    positionOnly.dispose()
  }
}

function buildReadyProxyEntry({
  geometry,
  source,
  exactCutterStatus,
  sourceTriangleCount,
  boundaryLoopCount,
  buildMs,
  warning = null,
}) {
  return {
    geometry,
    edgesGeometry: createEdgesGeometry(geometry),
    source,
    displayProxySource: source,
    watertight: true,
    unavailable: false,
    warning,
    exactCutterStatus,
    displayProxyStatus: 'ready',
    sourceTriangleCount,
    proxyTriangleCount: countTriangles(geometry),
    boundaryLoopCount,
    buildMs,
  }
}

function buildUnavailableEntry(
  warning = 'Instant preview unavailable for this mesh.',
  {
    exactCutterStatus = 'failed',
    sourceTriangleCount = 0,
    boundaryLoopCount = 0,
    buildMs = 0,
  } = {},
) {
  return {
    geometry: null,
    edgesGeometry: null,
    source: 'unavailable',
    displayProxySource: 'unavailable',
    watertight: false,
    unavailable: true,
    warning,
    exactCutterStatus,
    displayProxyStatus: 'failed',
    sourceTriangleCount,
    proxyTriangleCount: 0,
    boundaryLoopCount,
    buildMs,
  }
}

export function logDisplayGuideDiagnostics({ modelId, assetId, doubleSided = false }) {
  logGuideDiagnostics({ modelId, assetId, doubleSided })
}

/**
 * Closed editor-only proxy for instant stencil cutouts.
 * Uses a tolerant display path independent of strict exact cutter preparation.
 * Never throws. Never returns raw open STL geometry.
 */
export function getOrCreateClosedDisplayCutoutProxy({
  geometry,
  rotation,
  modelId,
  viewRevision = 0,
  scale = null,
  clearanceMm = 0,
  assetId = null,
  modelName = null,
}) {
  if (!geometry || !modelId || !rotation) {
    return finalizeProxyEntry(
      buildUnavailableEntry('missing-source-geometry', {
        exactCutterStatus: 'not-requested',
      }),
      'missing',
      false,
    )
  }

  const cacheKey = buildCacheKey(modelId, viewRevision, clearanceMm, scale)
  const cached = closedProxyCache.get(cacheKey)
  if (cached) {
    const canUpgradeToExact =
      cached.displayProxySource !== 'cached-exact' &&
      cached.displayProxySource !== 'normalized-worker' &&
      hasNormalizedCutterCache(modelId, viewRevision, scale)
    if (!canUpgradeToExact) {
      logProxyDiagnostics(cached, { modelId, assetId, buildMs: cached.buildMs ?? 0 })
      return finalizeProxyEntry(cached, cacheKey, true)
    }
    closedProxyCache.delete(cacheKey)
    cached.geometry?.dispose?.()
    cached.edgesGeometry?.dispose?.()
  }

  const startedAt = performance.now()

  try {
    const shellGeometry =
      clearanceMm > 0 ? getClearanceShellGeometry(geometry, clearanceMm) : null
    const sourceGeometry = shellGeometry ?? geometry
    const sourceTriangleCount = countTriangles(sourceGeometry)

    const cachedExact = tryCachedExactNormalizedProxy(modelId, viewRevision, scale)
    if (cachedExact) {
      closedProxyCache.set(cacheKey, cachedExact)
      evictOldestEntry()
      logProxyDiagnostics(cachedExact, {
        modelId,
        assetId,
        buildMs: performance.now() - startedAt,
      })
      return finalizeProxyEntry(cachedExact, cacheKey, false)
    }

    const baked = bakeLocalSourceGeometry(sourceGeometry, rotation, scale)
    let built

    try {
      const openStats = countSourceOpenBoundaryLoops(baked)
      if (openStats.boundaryEdgeCount > 0) {
        logDisplayProxyEvent('source-open', {
          objectId: modelId,
          assetId: assetId ?? null,
          modelName: modelName ?? null,
          boundaryLoopCount: openStats.boundaryLoopCount,
          boundaryEdgeCount: openStats.boundaryEdgeCount,
          sourceTriangleCount,
        })
      }

      const tolerant = buildTolerantDisplayProxyGeometry(baked)
      if (tolerant.status === 'ready' && tolerant.geometry) {
        built = buildReadyProxyEntry({
          geometry: tolerant.geometry,
          source: 'lightweight-repair',
          exactCutterStatus: 'failed',
          sourceTriangleCount: tolerant.sourceTriangleCount ?? sourceTriangleCount,
          boundaryLoopCount: tolerant.boundaryLoopCount ?? 0,
          buildMs: performance.now() - startedAt,
        })
      } else {
        const voxelGeometry = buildVoxelClosedProxy(baked)
        built = buildReadyProxyEntry({
          geometry: voxelGeometry,
          source: 'voxel-fallback',
          exactCutterStatus: 'failed',
          sourceTriangleCount,
          boundaryLoopCount: tolerant.boundaryLoopCount ?? openStats.boundaryLoopCount,
          buildMs: performance.now() - startedAt,
        })
      }
    } finally {
      baked.dispose()
    }

    closedProxyCache.set(cacheKey, built)
    evictOldestEntry()
    logProxyDiagnostics(built, { modelId, assetId, buildMs: built.buildMs ?? 0 })
    return finalizeProxyEntry(built, cacheKey, false)
  } catch (error) {
    const warning = error instanceof Error ? error.message : String(error)
    logDisplayProxyEvent('unavailable', {
      objectId: modelId,
      assetId: assetId ?? null,
      modelName: modelName ?? null,
      reason: warning,
    })
    const unavailable = buildUnavailableEntry(warning, {
      buildMs: performance.now() - startedAt,
    })
    closedProxyCache.set(cacheKey, unavailable)
    return finalizeProxyEntry(unavailable, cacheKey, false)
  }
}

export function clearDisplayCutterGeometryForModel(modelId) {
  if (!modelId) {
    return
  }
  for (const key of closedProxyCache.keys()) {
    if (key.startsWith(`${modelId}:`)) {
      const entry = closedProxyCache.get(key)
      closedProxyCache.delete(key)
      entry?.geometry?.dispose?.()
      entry?.edgesGeometry?.dispose?.()
    }
  }
}

export function clearDisplayCutterGeometryCache() {
  for (const entry of closedProxyCache.values()) {
    entry?.geometry?.dispose?.()
    entry?.edgesGeometry?.dispose?.()
  }
  closedProxyCache.clear()
  loggedGuideKeys.clear()
  loggedProxyKeys.clear()
}

export function getDisplayCutterGeometryCacheSize() {
  return closedProxyCache.size
}

export function resetDisplayCutterFallbackLogsForTests() {
  loggedGuideKeys.clear()
  loggedProxyKeys.clear()
}

export const getOrCreateDisplayCutterGeometry = getOrCreateClosedDisplayCutoutProxy
