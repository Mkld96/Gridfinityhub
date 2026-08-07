import {
  computeBlankBoundsFromBlock,
  computeTriangleMeshBounds,
  mergeTriangleMeshBounds,
  serializeBoundsPlain,
} from './cutoutOverlapSummary.js'
import { computeMeshSignedVolumeMm3 } from '../gridfinity/blankBody/meshMeshSummary.js'

export const BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3 = 1

function absVolume(mesh) {
  return Math.abs(computeMeshSignedVolumeMm3(mesh))
}

function readManifoldVolume(manifold, mesh, isEmpty) {
  if (isEmpty) {
    return 0
  }
  if (typeof manifold?.volume === 'function') {
    const volume = manifold.volume()
    if (Number.isFinite(volume)) {
      return Math.abs(volume)
    }
  }
  return absVolume(mesh)
}

function triangleCount(mesh) {
  const triVerts = mesh?.triVerts
  return triVerts?.length ? triVerts.length / 3 : 0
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

  const blankEmpty = blockManifold.isEmpty()
  const cutterEmpty = cutterManifold.isEmpty()
  const resultEmpty = resultManifold.isEmpty()

  const blankVolume = readManifoldVolume(blockManifold, blankMesh, blankEmpty)
  const cutterVolume = readManifoldVolume(cutterManifold, cutterMesh, cutterEmpty)
  const resultVolume = readManifoldVolume(resultManifold, resultMesh, resultEmpty)

  const blankTriangleCount = triangleCount(blankMesh)
  const cutterTriangleCount = triangleCount(cutterMesh)
  const resultTriangleCount = triangleCount(resultMesh)

  const intersectionManifold = blockManifold.intersect(cutterManifold)
  const intersectionEmpty = intersectionManifold.isEmpty()
  const intersectionMesh = intersectionEmpty ? null : intersectionManifold.getMesh()
  const intersectionVolume = intersectionEmpty
    ? 0
    : readManifoldVolume(intersectionManifold, intersectionMesh, intersectionEmpty)
  const intersectionBounds = intersectionEmpty
    ? null
    : serializeBoundsPlain(computeTriangleMeshBounds(intersectionMesh))
  intersectionManifold.delete?.()

  const removedVolume = Math.max(0, blankVolume - resultVolume)
  const subtractionChangedVolume =
    removedVolume > BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3
  const subtractionChangedTriangles = resultTriangleCount !== blankTriangleCount

  const cutterBounds = serializeBoundsPlain(computeTriangleMeshBounds(cutterMesh))
  const blankBounds = serializeBoundsPlain(computeTriangleMeshBounds(blankMesh))

  return {
    blankEmpty,
    cutterEmpty,
    resultEmpty,
    blankVolume,
    cutterVolume,
    intersectionVolume,
    intersectionEmpty,
    resultVolume,
    removedVolume,
    subtractionChangedVolume,
    subtractionChangedTriangles,
    blankBounds,
    cutterBounds,
    intersectionBounds,
    boundsOverlap: boundsOverlap(blankBounds, cutterBounds),
    blankTriangleCount,
    cutterTriangleCount,
    resultTriangleCount,
  }
}

/**
 * Inspection when the worker returns the blank unchanged (no cutter manifold).
 * @param {import('manifold-3d').Manifold} blockManifold
 */
export function inspectBlankOnlySubtraction(blockManifold) {
  const blankMesh = blockManifold.getMesh()
  const blankEmpty = blockManifold.isEmpty()
  const blankVolume = readManifoldVolume(blockManifold, blankMesh, blankEmpty)
  const blankTriangleCount = triangleCount(blankMesh)
  const blankBounds = serializeBoundsPlain(computeTriangleMeshBounds(blankMesh))

  return {
    blankEmpty,
    cutterEmpty: true,
    resultEmpty: blankEmpty,
    blankVolume,
    cutterVolume: 0,
    intersectionVolume: 0,
    intersectionEmpty: true,
    resultVolume: blankVolume,
    removedVolume: 0,
    subtractionChangedVolume: false,
    subtractionChangedTriangles: false,
    blankBounds,
    cutterBounds: null,
    intersectionBounds: null,
    boundsOverlap: false,
    blankTriangleCount,
    cutterTriangleCount: 0,
    resultTriangleCount: blankTriangleCount,
  }
}

/**
 * Plain object safe for worker postMessage and main-thread result handlers.
 * @param {object | null | undefined} inspection
 * @param {number | null | undefined} requestId
 */
export function serializeSubtractionInspection(inspection, requestId = null) {
  if (!inspection) {
    return null
  }

  return {
    requestId: requestId ?? inspection.requestId ?? null,
    blankVolume: inspection.blankVolume,
    cutterVolume: inspection.cutterVolume,
    intersectionVolume: inspection.intersectionVolume,
    resultVolume: inspection.resultVolume,
    removedVolume: inspection.removedVolume,
    blankBounds: inspection.blankBounds ?? null,
    cutterBounds: inspection.cutterBounds ?? null,
    boundsOverlap: inspection.boundsOverlap ?? false,
    blankTriangleCount: inspection.blankTriangleCount,
    cutterTriangleCount: inspection.cutterTriangleCount,
    resultTriangleCount: inspection.resultTriangleCount,
    blankEmpty: inspection.blankEmpty ?? false,
    cutterEmpty: inspection.cutterEmpty ?? false,
    resultEmpty: inspection.resultEmpty ?? false,
    intersectionEmpty: inspection.intersectionEmpty ?? true,
    subtractionChangedVolume: inspection.subtractionChangedVolume ?? false,
    subtractionChangedTriangles: inspection.subtractionChangedTriangles ?? false,
    intersectionBounds: inspection.intersectionBounds ?? null,
  }
}

export function mapBooleanSubtractionNoOpReason({
  blankVolume,
  cutterVolume,
  intersectionVolume,
  removedVolume,
  boundsOverlap: overlaps,
  blankSettingsMismatch = false,
  transformMismatch = false,
  worldBoundsMismatch = false,
}) {
  if (blankSettingsMismatch) {
    return 'result-equals-blank'
  }
  if (transformMismatch || worldBoundsMismatch) {
    return 'result-equals-blank'
  }
  if (cutterVolume <= BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3) {
    return 'cutter-empty'
  }
  if (!overlaps) {
    return 'no-bounds-overlap'
  }
  if (intersectionVolume <= BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3) {
    return 'zero-intersection'
  }
  if (removedVolume <= BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3) {
    return 'zero-removed-volume'
  }
  return null
}

/** @deprecated use mapBooleanSubtractionNoOpReason */
export function classifyBooleanSubtractionNoOp(params) {
  const mapped = mapBooleanSubtractionNoOpReason(params)
  if (!mapped) {
    return null
  }
  if (mapped === 'cutter-empty') {
    return 'empty-cutter'
  }
  if (mapped === 'no-bounds-overlap') {
    return 'cutter-does-not-overlap'
  }
  if (mapped === 'zero-intersection') {
    return 'cutter-does-not-overlap'
  }
  if (mapped === 'zero-removed-volume') {
    return 'cutter-contained-without-opening'
  }
  return mapped
}

export function inspectBooleanSubtractionFromMeshes({
  block,
  cutters,
  resultMesh,
}) {
  const cutterBounds = serializeBoundsPlain(mergeTriangleMeshBounds(cutters ?? []))
  const blankBounds = serializeBoundsPlain(computeBlankBoundsFromBlock(block ?? {}))
  const resultVolume = resultMesh ? absVolume(resultMesh) : 0
  const resultTriangleCount = resultMesh?.index
    ? resultMesh.index.count / 3
    : resultMesh?.attributes?.position
      ? resultMesh.attributes.position.count / 3
      : 0

  return {
    blankVolume: null,
    cutterVolume: null,
    intersectionVolume: null,
    resultVolume,
    removedVolume: null,
    subtractionChangedVolume: false,
    subtractionChangedTriangles: false,
    blankBounds,
    cutterBounds,
    boundsOverlap: boundsOverlap(blankBounds, cutterBounds),
    resultTriangleCount,
  }
}
