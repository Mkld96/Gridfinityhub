import { resolveModelPlacement } from '../modelOrientation/resolveModelPlacement.js'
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
  { modelId, viewRevision } = {},
) {
  if (!geometry) {
    throw new Error('No model geometry to cut.')
  }

  if (!modelId) {
    throw new Error('buildCutterTriangleMesh requires modelId for caching.')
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
  )
  return buildCutterFromNormalized(normalized, px, py, pz)
}
