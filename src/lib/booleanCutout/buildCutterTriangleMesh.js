import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
import { getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'
import { computeObjectBinPlacement } from '../cutoutObjects/combinedObjectBounds.js'
import { getSourceGeometryForAsset } from '../project/sourceGeometryCache.js'
import { assertOuterShellComplexityAllowed } from './outerShellComplexity.js'
import {
  buildCutterFromNormalized,
  getOrCreateNormalizedCutterMesh,
} from './normalizedCutterCache.js'

/**
 * Bake placement transform onto cached normalized cutter mesh for Manifold.
 */
export function buildCutterTriangleMesh(
  geometry,
  quaternion,
  positionOffset,
  binPreview,
  { modelId, viewRevision, scale, objectName, ignoreInternalCavities = false, fileSizeBytes = null } = {},
) {
  if (!geometry) {
    throw new Error('No model geometry to cut.')
  }

  if (!modelId) {
    throw new Error('buildCutterTriangleMesh requires modelId for caching.')
  }

  if (ignoreInternalCavities) {
    assertOuterShellComplexityAllowed(geometry, { fileSizeBytes })
  }

  const basePosition = resolveModelPlacement(geometry, quaternion, binPreview)
  const px = basePosition.x + (positionOffset?.x ?? 0)
  const py = basePosition.y
  const pz = basePosition.z + (positionOffset?.z ?? 0)

  const normalized = getOrCreateNormalizedCutterMesh(
    geometry,
    quaternion,
    modelId,
    viewRevision,
    scale,
    { ignoreInternalCavities },
  )

  if (normalized.deferOuterShell) {
    return {
      deferOuterShell: true,
      numProp: 3,
      vertProperties: normalized.vertProperties,
      triVerts: normalized.triVerts,
      flipWinding: normalized.flipWinding ?? false,
      normalizedCacheKey: normalized.normalizedCacheKey,
      placement: { x: px, y: py, z: pz },
      fileSizeBytes: fileSizeBytes ?? null,
      diagnostics: normalized.diagnostics ?? null,
      objectName,
    }
  }

  const cutter = buildCutterFromNormalized(normalized, px, py, pz)
  if (objectName) {
    cutter.objectName = objectName
    cutter.diagnostics = {
      ...(cutter.diagnostics ?? {}),
      objectName,
    }
  }
  return cutter
}

/**
 * Build cutter meshes for all enabled cutout objects (main thread).
 */
export function buildCuttersForCutoutObjects(
  cutoutObjects,
  binPreviewBase,
  sharedBinPlacement = null,
  { ignoreInternalCavities = false } = {},
) {
  const cutters = []

  for (const object of cutoutObjects ?? []) {
    if (!object.enabled || !object.geometry) {
      continue
    }

    const rotation = getObjectRotation(object)
    const binPreview = sharedBinPlacement
      ? computeObjectBinPlacement(sharedBinPlacement, object)
      : {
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
          viewRevision: object.viewRevision ?? 0,
          scale: object.scale,
          objectName: object.name,
          ignoreInternalCavities,
          fileSizeBytes,
        },
      )
      cutters.push(cutter)
    } catch (error) {
      error.objectId = object.id
      error.objectName = object.name ?? object.sourceFileName
      error.stage = error.stage ?? 'cutter-preparation'
      throw error
    }
  }

  return cutters
}
