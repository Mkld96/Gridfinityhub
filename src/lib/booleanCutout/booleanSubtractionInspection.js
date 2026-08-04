import {
  computeBlankBoundsFromBlock,
  computeTriangleMeshBounds,
  mergeTriangleMeshBounds,
} from './cutoutOverlapSummary.js'
import { computeMeshSignedVolumeMm3 } from '../gridfinity/blankBody/meshMeshSummary.js'

export const BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3 = 1

function absVolume(mesh) {
  return Math.abs(computeMeshSignedVolumeMm3(mesh))
}

function serializeBounds(bounds) {
  if (!bounds?.min || !bounds?.max) {
    return null
  }
  return {
    min: { ...bounds.min },
    max: { ...bounds.max },
  }
}

function boundsOverlap(boundsA, boundsB) {
  if (!boundsA?.min || !boundsB?.min) {
    return false
  }
  return (
    boundsA.min.x <= boundsB.max.x &&
    boundsA.max.x >= boundsB.min.x &&
    boundsA.min.y <= boundsB.max.y &&
    boundsA.max.y >= boundsB.min.y &&
    boundsA.min.z <= boundsB.max.z &&
    boundsA.max.z >= boundsB.min.z
  )
}

/**
 * @param {import('manifold-3d').Manifold} blockManifold
 * @param {import('manifold-3d').Manifold} cutterManifold
 * @param {import('manifold-3d').Manifold} resultManifold
 */
export function inspectBooleanSubtraction(blockManifold, cutterManifold, resultManifold) {
  const blankMesh = blockManifold.getMesh()
  const cutterMesh = cutterManifold.getMesh()
  const resultMesh = resultManifold.getMesh()

  const blankVolume = absVolume(blankMesh)
  const cutterVolume = absVolume(cutterMesh)
  const resultVolume = absVolume(resultMesh)

  const intersectionManifold = blockManifold.intersect(cutterManifold)
  const intersectionVolume = intersectionManifold.isEmpty()
    ? 0
    : absVolume(intersectionManifold.getMesh())
  intersectionManifold.delete?.()

  const removedVolume = Math.max(0, blankVolume - resultVolume)
  const subtractionChangedVolume =
    removedVolume > BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3

  const cutterBounds = computeTriangleMeshBounds(cutterMesh)
  const blankBounds = computeTriangleMeshBounds(blankMesh)

  return {
    blankVolume,
    cutterVolume,
    intersectionVolume,
    resultVolume,
    removedVolume,
    subtractionChangedVolume,
    blankBounds: serializeBounds(blankBounds),
    cutterBounds: serializeBounds(cutterBounds),
    boundsOverlap: boundsOverlap(blankBounds, cutterBounds),
  }
}

export function classifyBooleanSubtractionNoOp({
  blankVolume,
  cutterVolume,
  intersectionVolume,
  removedVolume,
  boundsOverlap: overlaps,
  blankSettingsMismatch = false,
  transformMismatch = false,
}) {
  if (blankSettingsMismatch) {
    return 'blank-settings-mismatch'
  }
  if (transformMismatch) {
    return 'transform-mismatch'
  }
  if (cutterVolume <= BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3) {
    return 'empty-cutter'
  }
  if (!overlaps || intersectionVolume <= BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3) {
    return 'cutter-does-not-overlap'
  }
  if (removedVolume <= BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3) {
    return 'cutter-contained-without-opening'
  }
  return null
}

export function inspectBooleanSubtractionFromMeshes({
  block,
  cutters,
  resultMesh,
}) {
  const cutterBounds = mergeTriangleMeshBounds(cutters ?? [])
  const blankBounds = computeBlankBoundsFromBlock(block ?? {})
  const blankVolume = null
  const cutterVolume = null
  const resultVolume = resultMesh ? absVolume(resultMesh) : 0
  const intersectionVolume = null
  const removedVolume = null

  return {
    blankVolume,
    cutterVolume,
    intersectionVolume,
    resultVolume,
    removedVolume,
    subtractionChangedVolume: false,
    blankBounds: serializeBounds(blankBounds),
    cutterBounds: serializeBounds(cutterBounds),
    boundsOverlap: boundsOverlap(blankBounds, cutterBounds),
  }
}
