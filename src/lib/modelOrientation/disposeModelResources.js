/**
 * Release model assets owned by App state (not the render component).
 */
export function disposeOwnedModelViewResources({ geometry, sourceObjectUrl }) {
  geometry?.dispose?.()

  if (sourceObjectUrl) {
    URL.revokeObjectURL(sourceObjectUrl)
  }
}

/** Local mesh material created by UploadedModel. */
export function disposeMeshMaterial(material) {
  material?.dispose?.()
}
