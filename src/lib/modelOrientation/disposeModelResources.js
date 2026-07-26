import { disposeClearanceShellCache } from '../gridfinity/buildClearanceShellGeometry.js'

/**
 * Release model assets owned by App state (not the render component).
 */
export function disposeOwnedModelViewResources({ geometry, sourceObjectUrl }) {
  if (geometry) {
    disposeClearanceShellCache(geometry)
    geometry.dispose()
  }

  if (sourceObjectUrl) {
    URL.revokeObjectURL(sourceObjectUrl)
  }
}

/** Local mesh material created by UploadedModel. */
export function disposeMeshMaterial(material) {
  material?.dispose?.()
}
