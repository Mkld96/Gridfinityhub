import * as THREE from 'three'
import { diagnosticsEnabled } from '../diagnostics/gridfinityDiagnostics.js'

/** @type {Map<string, import('three').Mesh>} */
const guideMeshes = new Map()

function logGuideRegistryChange({
  action,
  objectId,
  meshUuid = null,
  previousMeshUuid = null,
  reason = 'unknown',
}) {
  if (!diagnosticsEnabled) {
    return
  }

  console.info(`[guide-mesh-registry] ${action}`, {
    objectId,
    meshUuid,
    previousMeshUuid,
    registeredGuideCount: guideMeshes.size,
    reason,
  })
}

/**
 * Register a guide mesh for an object. No-op when the same mesh is already registered.
 */
export function registerGuideMesh(objectId, mesh, { reason = 'register' } = {}) {
  if (!objectId || !mesh) {
    return false
  }

  const previous = guideMeshes.get(objectId)
  if (previous === mesh) {
    return false
  }

  guideMeshes.set(objectId, mesh)
  logGuideRegistryChange({
    action: previous ? 'replaced' : 'registered',
    objectId,
    meshUuid: mesh.uuid,
    previousMeshUuid: previous?.uuid ?? null,
    reason,
  })
  return true
}

/**
 * Unregister only if the provided mesh is still the current registry entry.
 */
export function unregisterGuideMesh(objectId, mesh, { reason = 'unregister' } = {}) {
  if (!objectId || !mesh) {
    return false
  }

  const current = guideMeshes.get(objectId)
  if (current !== mesh) {
    return false
  }

  guideMeshes.delete(objectId)
  logGuideRegistryChange({
    action: 'unregistered',
    objectId,
    meshUuid: mesh.uuid,
    previousMeshUuid: mesh.uuid,
    reason,
  })
  return true
}

export function clearGuideMeshRegistry() {
  guideMeshes.clear()
}

export function getRegisteredGuideCount() {
  return guideMeshes.size
}

export function getRegisteredGuideMesh(objectId) {
  return guideMeshes.get(objectId) ?? null
}

export function logGuideMeshRegistryDiagnostics(changedObjectId = null, changedMesh = null) {
  if (!diagnosticsEnabled) {
    return
  }

  const entries = []
  for (const [objectId, mesh] of guideMeshes) {
    entries.push({
      objectId,
      guideMeshUuid: mesh?.uuid ?? null,
      visible: mesh?.visible ?? false,
      raycastEnabled: typeof mesh?.raycast === 'function',
    })
  }

  console.info('[guide-mesh-registry] snapshot', {
    changedObjectId,
    changedGuideMeshUuid: changedMesh?.uuid ?? null,
    registeredGuideCount: guideMeshes.size,
    guides: entries,
  })
}

function raycastGuideMeshEntry(mesh, raycaster) {
  mesh.updateMatrixWorld?.(true)

  const savedLayersMask = raycaster.layers.mask
  raycaster.layers.enableAll()

  const hits = []
  if (mesh?.isMesh) {
    THREE.Mesh.prototype.raycast.call(mesh, raycaster, hits)
  } else if (mesh?.isLineSegments) {
    THREE.LineSegments.prototype.raycast.call(mesh, raycaster, hits)
  }

  raycaster.layers.mask = savedLayersMask
  return hits
}

/**
 * @returns {{ hits: Array<{ objectId: string, distance: number }> }}
 */
export function raycastAllGuideMeshes(raycaster) {
  /** @type {Array<{ objectId: string, distance: number }>} */
  const hits = []

  for (const [objectId, mesh] of guideMeshes) {
    if (!mesh?.visible) {
      continue
    }

    const meshHits = raycastGuideMeshEntry(mesh, raycaster)
    if (meshHits.length === 0) {
      continue
    }

    meshHits.sort((a, b) => a.distance - b.distance)
    hits.push({ objectId, distance: meshHits[0].distance })
  }

  hits.sort((a, b) => a.distance - b.distance)
  return { hits }
}

/**
 * @returns {{ objectId: string, distance: number } | null}
 */
export function raycastNearestGuideMesh(raycaster) {
  const { hits } = raycastAllGuideMeshes(raycaster)
  return hits[0] ?? null
}
