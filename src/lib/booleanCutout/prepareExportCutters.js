import { getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'
import { getSourceGeometryForAsset } from '../project/sourceGeometryCache.js'
import { buildCutterTriangleMesh } from './buildCutterTriangleMesh.js'

export function countSourceGeometryTriangles(geometry) {
  if (!geometry) {
    return 0
  }

  const index = geometry.getIndex()
  if (index) {
    return index.count / 3
  }

  const position = geometry.getAttribute('position')
  return position ? Math.floor(position.count / 3) : 0
}

function countPreparedCutterTriangles(cutter) {
  return cutter?.triVerts ? cutter.triVerts.length / 3 : 0
}

function yieldToUi() {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve)
  })
}

/**
 * Prepare strict Manifold cutters one at a time for export.
 * Uses normalized exact geometry — never display or voxel proxies.
 */
export async function prepareExportCutters({
  cutoutObjects,
  binPreviewBase,
  onCutterProgress,
  onCutterPrepared,
  ignoreInternalCavities = false,
}) {
  const cutters = []
  const total = cutoutObjects?.length ?? 0

  for (let index = 0; index < total; index += 1) {
    const object = cutoutObjects[index]
    onCutterProgress?.({
      index: index + 1,
      total,
      objectId: object.id,
      objectName: object.name,
    })
    await yieldToUi()

    const preparationStartedAt = performance.now()
    const sourceTriangleCount = countSourceGeometryTriangles(object.geometry)

    if (!object.geometry) {
      const error = new Error('Object has no source geometry.')
      error.objectId = object.id
      error.objectName = object.name ?? object.sourceFileName
      error.stage = 'geometry-validation'
      onCutterPrepared?.({
        objectId: object.id,
        sourceTriangleCount,
        preparedTriangleCount: 0,
        preparationMs: performance.now() - preparationStartedAt,
        status: 'failed',
      })
      throw error
    }

    const rotation = getObjectRotation(object)
    const binPreview = {
      ...binPreviewBase,
      objectRecessMm: object.recessMm,
    }

    try {
      const source = getSourceGeometryForAsset(object.assetId)
      const fileSizeBytes = source?.arrayBuffer?.byteLength ?? null
      const cutter = buildCutterTriangleMesh(
        object.geometry,
        rotation,
        object.position,
        binPreview,
        {
          modelId: object.id,
          viewRevision: object.viewRevision,
          scale: object.scale,
          objectName: object.name,
          ignoreInternalCavities,
          fileSizeBytes,
        },
      )
      const preparedTriangleCount = countPreparedCutterTriangles(cutter)
      const preparationMs = performance.now() - preparationStartedAt

      onCutterPrepared?.({
        objectId: object.id,
        sourceTriangleCount,
        preparedTriangleCount,
        preparationMs,
        status: 'ok',
      })

      cutters.push(cutter)
    } catch (error) {
      error.objectId = object.id
      error.objectName = object.name ?? object.sourceFileName
      error.stage = error.stage ?? 'cutter-preparation'
      onCutterPrepared?.({
        objectId: object.id,
        sourceTriangleCount,
        preparedTriangleCount: 0,
        preparationMs: performance.now() - preparationStartedAt,
        status: 'failed',
      })
      throw error
    }
  }

  return cutters
}
