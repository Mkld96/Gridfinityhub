/** @type {Map<string, { arrayBuffer: ArrayBuffer, fileName: string }>} */
const sourceByAssetId = new Map()

export function storeSourceGeometryForAsset(assetId, arrayBuffer, fileName) {
  if (!assetId || !arrayBuffer) {
    return
  }
  sourceByAssetId.set(assetId, {
    arrayBuffer,
    fileName: fileName ?? 'model.stl',
  })
}

export function getSourceGeometryForAsset(assetId) {
  if (!assetId) {
    return null
  }
  return sourceByAssetId.get(assetId) ?? null
}

export function removeSourceGeometryForAsset(assetId) {
  if (!assetId) {
    return false
  }
  return sourceByAssetId.delete(assetId)
}

export function clearSourceGeometryCache() {
  sourceByAssetId.clear()
}

export function hasSourceGeometryForAsset(assetId) {
  return sourceByAssetId.has(assetId)
}
