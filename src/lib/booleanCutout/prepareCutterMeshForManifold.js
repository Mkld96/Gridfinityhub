import * as THREE from 'three'
import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import {
  buildWeldToleranceCandidates,
  computeBoundingBoxDiagonal,
  extractPositionOnlyGeometry,
  weldMeshByPositionOnly,
} from './positionOnlyWeld.js'
import { repairSmallBoundaryLoops } from './repairSmallBoundaryLoops.js'
import {
  CutterPreparationErrorCode,
  classifyMeshPreparationFailure,
  createCutterPreparationError,
} from './cutterPreparationErrors.js'

const MIN_TRIANGLE_AREA_MM2 = 1e-8

const _edge1 = new THREE.Vector3()
const _edge2 = new THREE.Vector3()
const _cross = new THREE.Vector3()

/**
 * Position-only weld, optional small-hole repair, cleanup, and Manifold buffers.
 * Exact export / boolean preparation only — never used for editor display meshes.
 */
export function prepareCutterMeshFromGeometry(
  bakedGeometry,
  { flipWinding = false } = {},
) {
  const wasIndexed = bakedGeometry.index != null
  const originalVertexCount = bakedGeometry.attributes.position.count

  const positionOnly = extractPositionOnlyGeometry(bakedGeometry)
  const boundingBoxDiagonal = computeBoundingBoxDiagonal(positionOnly)
  const toleranceCandidates = buildWeldToleranceCandidates(boundingBoxDiagonal)

  const weldAttempts = []
  const attemptRecords = []
  let weldedChoice = null

  try {
    for (const tolerance of toleranceCandidates) {
      const attempt = attemptWeldAtTolerance(positionOnly, {
        tolerance,
        flipWinding,
        originalVertexCount,
        wasIndexed,
      })
      attemptRecords.push({ ...attempt, tolerance })
      weldAttempts.push(attempt.summary)

      if (
        attempt.summary.boundaryEdgeCount === 0 &&
        attempt.summary.nonManifoldEdgeCount === 0
      ) {
        weldedChoice = attemptRecords.at(-1)
        break
      }
    }

    if (!weldedChoice) {
      weldedChoice = pickBestWeldAttempt(attemptRecords)
    }

    if (!weldedChoice) {
      throw createCutterPreparationError(
        CutterPreparationErrorCode.EMPTY_CUTTER,
        'Cutter weld produced no geometry.',
      )
    }

    let { vertProperties, triVerts } = weldedChoice
    let repairReport = null
    let userNotice = null

    const edgesAfterWeld = analyzeTriangleMeshEdges(triVerts)
    if (
      edgesAfterWeld.boundaryEdgeCount > 0 ||
      edgesAfterWeld.nonManifoldEdgeCount > 0
    ) {
      const repair = repairSmallBoundaryLoops(vertProperties, triVerts, {
        boundingBoxDiagonal,
      })
      vertProperties = repair.vertProperties
      triVerts = repair.triVerts
      repairReport = repair.report
      userNotice = repair.userNotice

      const { triVerts: cleanedTriVerts, removedDegenerateTriangleCount } =
        cleanIndexedTriangles(vertProperties, triVerts, MIN_TRIANGLE_AREA_MM2)

      triVerts = cleanedTriVerts
      repairReport.removedDegenerateAfterRepair = removedDegenerateTriangleCount

      const finalEdges = analyzeTriangleMeshEdges(triVerts)
      if (
        finalEdges.boundaryEdgeCount > 0 ||
        finalEdges.nonManifoldEdgeCount > 0
      ) {
        const code = classifyMeshPreparationFailure(finalEdges)
        throw createCutterPreparationError(
          code,
          code === CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES
            ? 'Cutter mesh still has boundary edges after small-hole repair.'
            : 'Cutter mesh still has non-manifold edges after small-hole repair.',
          {
            repairReport: repairReport,
            boundaryDiagnostics: repairReport?.boundaryDiagnostics ?? null,
            diagnostics: {
              boundaryEdgeCount: finalEdges.boundaryEdgeCount,
              nonManifoldEdgeCount: finalEdges.nonManifoldEdgeCount,
              repairReport,
            },
          },
        )
      }
    }

    const finalEdgeStats = analyzeTriangleMeshEdges(triVerts)

    const diagnostics = {
      originalVertexCount,
      weldedVertexCount: weldedChoice.summary.weldedVertexCount,
      triangleCount: triVerts.length / 3,
      wasIndexed,
      removedDegenerateTriangleCount:
        weldedChoice.summary.removedDegenerateTriangleCount +
        (repairReport?.removedDegenerateAfterRepair ?? 0),
      boundaryEdgeCount: finalEdgeStats.boundaryEdgeCount,
      nonManifoldEdgeCount: finalEdgeStats.nonManifoldEdgeCount,
      chosenTolerance: weldedChoice.tolerance,
      weldAttempts,
      repairReport,
      userNotice,
    }

    return {
      numProp: 3,
      vertProperties,
      triVerts,
      diagnostics,
    }
  } finally {
    positionOnly.dispose()
  }
}

function pickBestWeldAttempt(attemptRecords) {
  if (!attemptRecords.length) {
    return null
  }

  return [...attemptRecords].sort((a, b) => {
    const boundaryDiff =
      a.summary.boundaryEdgeCount - b.summary.boundaryEdgeCount
    if (boundaryDiff !== 0) {
      return boundaryDiff
    }
    const nmDiff =
      a.summary.nonManifoldEdgeCount - b.summary.nonManifoldEdgeCount
    if (nmDiff !== 0) {
      return nmDiff
    }
    return a.tolerance - b.tolerance
  })[0]
}

function attemptWeldAtTolerance(positionOnlyGeometry, options) {
  const { tolerance, flipWinding, originalVertexCount, wasIndexed } = options

  const welded = weldMeshByPositionOnly(positionOnlyGeometry, tolerance)
  let { vertProperties, triVerts } = welded

  if (flipWinding) {
    triVerts = triVerts.slice()
    flipTriangleWindingInPlace(triVerts)
  }

  const { triVerts: cleanedTriVerts, removedDegenerateTriangleCount } =
    cleanIndexedTriangles(vertProperties, triVerts, MIN_TRIANGLE_AREA_MM2)

  const edgeStats =
    cleanedTriVerts.length > 0
      ? analyzeTriangleMeshEdges(cleanedTriVerts)
      : {
          boundaryEdgeCount: Number.POSITIVE_INFINITY,
          nonManifoldEdgeCount: Number.POSITIVE_INFINITY,
          manifoldEdgeCount: 0,
        }

  return {
    vertProperties,
    triVerts: cleanedTriVerts,
    summary: {
      tolerance,
      originalVertexCount,
      weldedVertexCount: welded.weldedVertexCount,
      removedDegenerateTriangleCount,
      wasIndexed,
      triangleCount: cleanedTriVerts.length / 3,
      ...edgeStats,
    },
  }
}

function flipTriangleWindingInPlace(triVerts) {
  for (let t = 0; t < triVerts.length; t += 3) {
    const tmp = triVerts[t + 1]
    triVerts[t + 1] = triVerts[t + 2]
    triVerts[t + 2] = tmp
  }
}

function cleanIndexedTriangles(vertProperties, triVerts, areaEpsilon) {
  const kept = []
  let removedDegenerateTriangleCount = 0

  for (let t = 0; t < triVerts.length; t += 3) {
    const ia = triVerts[t]
    const ib = triVerts[t + 1]
    const ic = triVerts[t + 2]

    if (ia === ib || ib === ic || ia === ic) {
      removedDegenerateTriangleCount += 1
      continue
    }

    if (
      !isFiniteVertex(vertProperties, ia) ||
      !isFiniteVertex(vertProperties, ib) ||
      !isFiniteVertex(vertProperties, ic)
    ) {
      removedDegenerateTriangleCount += 1
      continue
    }

    const area = triangleArea(vertProperties, ia, ib, ic)
    if (!Number.isFinite(area) || area <= areaEpsilon) {
      removedDegenerateTriangleCount += 1
      continue
    }

    kept.push(ia, ib, ic)
  }

  return {
    triVerts: new Uint32Array(kept),
    removedDegenerateTriangleCount,
  }
}

function isFiniteVertex(vertProperties, index) {
  const base = index * 3
  return (
    Number.isFinite(vertProperties[base]) &&
    Number.isFinite(vertProperties[base + 1]) &&
    Number.isFinite(vertProperties[base + 2])
  )
}

function triangleArea(vertProperties, ia, ib, ic) {
  readVertex(vertProperties, ia, _edge1)
  readVertex(vertProperties, ib, _edge2)
  _edge2.sub(_edge1)
  readVertex(vertProperties, ic, _cross)
  _cross.sub(_edge1)
  return _edge2.cross(_cross).length() * 0.5
}

function readVertex(vertProperties, index, target) {
  const base = index * 3
  return target.set(
    vertProperties[base],
    vertProperties[base + 1],
    vertProperties[base + 2],
  )
}
