import * as THREE from 'three'
import { createModelId, createModelViewState } from '../modelOrientation/modelView.js'
import { registerCutoutAsset } from '../cutoutObjects/cutoutAssetRegistry.js'
import { sanitizeCutoutObjectName } from '../cutoutObjects/cutoutObjectState.js'
import { loadStlFromArrayBuffer } from '../loadStlFromArrayBuffer.js'
import { storeSourceGeometryForAsset } from './sourceGeometryCache.js'

function deserializeQuaternion(value) {
  return new THREE.Quaternion(
    value?.x ?? 0,
    value?.y ?? 0,
    value?.z ?? 0,
    value?.w ?? 1,
  )
}

/**
 * Build a cutout object from validated project data using the normal upload path.
 */
export function createCutoutObjectFromProjectEntry(entry, { remapId = null } = {}) {
  const fileName =
    entry.sourceGeometry?.originalFileName ??
    entry.name ??
    'model.stl'

  const loadResult = loadStlFromArrayBuffer(entry.decodedArrayBuffer, fileName)
  const id = remapId ?? entry.id
  const modelView = createModelViewState(loadResult.geometry, {
    modelId: id,
    sourceObjectUrl: loadResult.objectUrl,
    sourceFileName: loadResult.fileName,
  })

  const asset = registerCutoutAsset({
    geometry: modelView.geometry,
    sourceObjectUrl: loadResult.objectUrl,
    sourceFileName: loadResult.fileName,
    meshRevision: entry.meshRevision ?? 0,
  })

  storeSourceGeometryForAsset(
    asset.assetId,
    loadResult.sourceArrayBuffer,
    loadResult.fileName,
  )

  return {
    id,
    assetId: asset.assetId,
    name: sanitizeCutoutObjectName(entry.name ?? fileName),
    sourceFileName: loadResult.fileName,
    sourceObjectUrl: loadResult.objectUrl,
    geometry: modelView.geometry,
    autoOrientation: deserializeQuaternion(entry.autoOrientation),
    userRotation: deserializeQuaternion(entry.userRotation),
    dimensionsMm: modelView.dimensionsMm,
    dimensionsNumeric: modelView.dimensionsNumeric,
    gridfinityRecommendation: modelView.gridfinityRecommendation,
    viewRevision: entry.viewRevision ?? 0,
    meshRevision: entry.meshRevision ?? 0,
    position: {
      x: entry.position?.x ?? 0,
      y: entry.position?.y ?? 0,
      z: entry.position?.z ?? 0,
    },
    scale: {
      x: entry.scale?.x ?? 1,
      y: entry.scale?.y ?? 1,
      z: entry.scale?.z ?? 1,
    },
    recessMm: entry.recessMm ?? 0,
    clearanceMm: entry.clearanceMm ?? 0,
    visible: entry.visible !== false,
    enabled: entry.enabled !== false,
  }
}

export function resolveUniqueObjectIds(entries, existingIds = new Set()) {
  const usedIds = new Set(existingIds)
  const idMap = new Map()

  for (const entry of entries) {
    let nextId = entry.id
    if (!nextId || usedIds.has(nextId)) {
      nextId = createModelId()
    }
    usedIds.add(nextId)
    idMap.set(entry.id, nextId)
  }

  return idMap
}

export function remapUiSelectionIds(uiState, idMap) {
  const mapId = (id) => (id && idMap.has(id) ? idMap.get(id) : id)

  const selectedObjectIds = (uiState?.selectedObjectIds ?? [])
    .map(mapId)
    .filter(Boolean)

  let selectedObjectId = mapId(uiState?.selectedObjectId)
  if (selectedObjectId && !selectedObjectIds.includes(selectedObjectId)) {
    selectedObjectIds.push(selectedObjectId)
  }
  if (!selectedObjectId && selectedObjectIds.length > 0) {
    selectedObjectId = selectedObjectIds[0]
  }

  return {
    selectedObjectId: selectedObjectId ?? null,
    selectedObjectIds,
  }
}
