import { createModelId } from '../modelOrientation/modelView.js'
import { disposeOwnedModelViewResources } from '../modelOrientation/disposeModelResources.js'
import { detachDisplayGeometryCacheForAsset } from '../modelOrientation/displayGeometryCache.js'

/** @typedef {{
 *   assetId: string,
 *   geometry: import('three').BufferGeometry,
 *   sourceObjectUrl: string | null,
 *   sourceFileName: string | null,
 *   meshRevision: number,
 *   refCount: number,
 * }} CutoutAsset */

/** @type {Map<string, CutoutAsset>} */
const assets = new Map()

/**
 * Register immutable source mesh data shared by one or more cutout objects.
 * Initial refCount is 1 (owned by the creating object).
 */
export function registerCutoutAsset({
  geometry,
  sourceObjectUrl = null,
  sourceFileName = null,
  meshRevision = 0,
  assetId = createModelId(),
}) {
  if (!geometry) {
    throw new Error('registerCutoutAsset requires geometry')
  }

  const entry = {
    assetId,
    geometry,
    sourceObjectUrl,
    sourceFileName,
    meshRevision,
    refCount: 1,
  }
  assets.set(assetId, entry)
  return entry
}

export function getCutoutAsset(assetId) {
  if (!assetId) {
    return null
  }
  return assets.get(assetId) ?? null
}

export function retainCutoutAsset(assetId) {
  const asset = getCutoutAsset(assetId)
  if (!asset) {
    return null
  }
  asset.refCount += 1
  return asset
}

export function releaseCutoutAsset(assetId) {
  const asset = getCutoutAsset(assetId)
  if (!asset) {
    return false
  }

  asset.refCount -= 1
  if (asset.refCount > 0) {
    return false
  }

  assets.delete(assetId)
  detachDisplayGeometryCacheForAsset(assetId, asset.geometry)
  disposeOwnedModelViewResources({
    geometry: asset.geometry,
    sourceObjectUrl: asset.sourceObjectUrl,
  })
  return true
}

export function clearCutoutAssetRegistry() {
  for (const asset of assets.values()) {
    disposeOwnedModelViewResources({
      geometry: asset.geometry,
      sourceObjectUrl: asset.sourceObjectUrl,
    })
  }
  assets.clear()
}
