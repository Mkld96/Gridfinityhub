import * as THREE from 'three'
import { detectBoundaryLoops } from './boundaryLoopAnalysis.js'
import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import {
  authoritativeGeometryFromManifoldMesh,
  createBooleanCutoutRenderGeometry,
} from './manifoldToThreeGeometry.js'
import {
  buildWeldToleranceCandidates,
  computeBoundingBoxDiagonal,
  extractPositionOnlyGeometry,
  weldMeshByPositionOnly,
} from './positionOnlyWeld.js'
import {
  referenceNormalForLoopEdge,
  triangulatePlanarLoopFill,
} from './planarLoopTriangulation.js'

const MIN_TRIANGLE_AREA_MM2 = 1e-8

/** Editor-only display closure limits — more permissive than exact cutter repair. */
const DISPLAY_REPAIR_LIMITS = {
  maxPerimeterMm: 80,
  maxAreaMm2: 250,
  maxPlanarityErrorMm: 0.5,
  maxLoopVertices: 128,
  minLoopVertices: 3,
  maxLoopBboxDiagonalMm: 40,
}

function getDisplayRepairLimits(boundingBoxDiagonal) {
  const scale = Math.max(1, Math.min(boundingBoxDiagonal, 120))
  return {
    ...DISPLAY_REPAIR_LIMITS,
    maxPerimeterMm: Math.min(80, scale * 0.6),
    maxAreaMm2: Math.min(250, scale * 0.08),
    maxLoopBboxDiagonalMm: Math.min(40, scale * 0.35),
  }
}

function evaluateDisplayLoopSafety(loop, limits) {
  if (!loop.closed || loop.branched) {
    return false
  }
  if (loop.vertexCount < limits.minLoopVertices || loop.vertexCount > limits.maxLoopVertices) {
    return false
  }
  if (loop.perimeter > limits.maxPerimeterMm) {
    return false
  }
  if (loop.bboxDiagonal > limits.maxLoopBboxDiagonalMm) {
    return false
  }
  if (!loop.plane || loop.planarityError > limits.maxPlanarityErrorMm) {
    return false
  }
  return true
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
    kept.push(ia, ib, ic)
  }

  return {
    triVerts: new Uint32Array(kept),
    removedDegenerateTriangleCount,
  }
}

function repairDisplayBoundaryLoops(vertProperties, triVerts, limits) {
  let workingVerts = vertProperties
  let workingTris = triVerts
  let repairedLoops = 0
  let totalBoundaryLoops = 0

  for (let pass = 0; pass < 512; pass += 1) {
    const { loops, boundaryEdgeCount } = detectBoundaryLoops(workingVerts, workingTris)
    totalBoundaryLoops = Math.max(totalBoundaryLoops, loops.length)
    if (boundaryEdgeCount === 0) {
      break
    }

    let candidate = null
    for (const loop of loops) {
      if (!evaluateDisplayLoopSafety(loop, limits)) {
        continue
      }
      if (!candidate || loop.perimeter < candidate.perimeter) {
        candidate = loop
      }
    }
    if (!candidate) {
      break
    }

    const refNormal = referenceNormalForLoopEdge(
      workingVerts,
      workingTris,
      candidate.edgeKeys[0],
    )

    try {
      const fill = triangulatePlanarLoopFill(
        workingVerts,
        workingTris,
        candidate.vertices,
        candidate.plane,
        refNormal,
      )

      if (fill.filledAreaMm2 > limits.maxAreaMm2) {
        break
      }

      const afterFill = analyzeTriangleMeshEdges(fill.triVerts)
      if (afterFill.nonManifoldEdgeCount > 0) {
        break
      }

      workingVerts = fill.vertProperties
      workingTris = fill.triVerts
      repairedLoops += 1
    } catch {
      break
    }
  }

  const afterEdges = analyzeTriangleMeshEdges(workingTris)
  return {
    vertProperties: workingVerts,
    triVerts: workingTris,
    repairedLoops,
    totalBoundaryLoops,
    boundaryEdgeCount: afterEdges.boundaryEdgeCount,
    nonManifoldEdgeCount: afterEdges.nonManifoldEdgeCount,
  }
}

function buffersToRenderGeometry(vertProperties, triVerts) {
  const authoritative = authoritativeGeometryFromManifoldMesh({
    vertProperties,
    triVerts,
    numProp: 3,
  })
  const geometry = createBooleanCutoutRenderGeometry(authoritative)
  authoritative.dispose()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

/**
 * Editor-only tolerant closure for instant-cutout display proxies.
 * Never throws. Does not use strict exact cutter preparation.
 */
export function buildTolerantDisplayProxyGeometry(bakedGeometry) {
  const positionOnly = extractPositionOnlyGeometry(bakedGeometry)
  const boundingBoxDiagonal = computeBoundingBoxDiagonal(positionOnly)
  const limits = getDisplayRepairLimits(boundingBoxDiagonal)
  const sourceTriangleCount = positionOnly.index
    ? Math.floor(positionOnly.index.count / 3)
    : Math.floor(positionOnly.attributes.position.count / 3)

  try {
    const toleranceCandidates = buildWeldToleranceCandidates(boundingBoxDiagonal)
    let weldedChoice = null

    for (const tolerance of toleranceCandidates) {
      const welded = weldMeshByPositionOnly(positionOnly, tolerance)
      let { vertProperties, triVerts } = welded
      const cleaned = cleanIndexedTriangles(vertProperties, triVerts, MIN_TRIANGLE_AREA_MM2)
      triVerts = cleaned.triVerts

      const edgeStats = analyzeTriangleMeshEdges(triVerts)
      if (
        edgeStats.boundaryEdgeCount === 0 &&
        edgeStats.nonManifoldEdgeCount === 0
      ) {
        weldedChoice = { vertProperties, triVerts, boundaryLoopCount: 0 }
        break
      }

      weldedChoice = {
        vertProperties,
        triVerts,
        boundaryLoopCount: detectBoundaryLoops(vertProperties, triVerts).loops.length,
      }
    }

    if (!weldedChoice) {
      return {
        geometry: null,
        status: 'failed',
        source: 'unavailable',
        sourceTriangleCount,
        proxyTriangleCount: 0,
        boundaryLoopCount: 0,
        repairedLoops: 0,
      }
    }

    let { vertProperties, triVerts, boundaryLoopCount } = weldedChoice
    let repairedLoops = 0

    const edgesAfterWeld = analyzeTriangleMeshEdges(triVerts)
    if (
      edgesAfterWeld.boundaryEdgeCount > 0 ||
      edgesAfterWeld.nonManifoldEdgeCount > 0
    ) {
      const repair = repairDisplayBoundaryLoops(vertProperties, triVerts, limits)
      vertProperties = repair.vertProperties
      triVerts = repair.triVerts
      repairedLoops = repair.repairedLoops
      boundaryLoopCount = repair.totalBoundaryLoops

      const cleaned = cleanIndexedTriangles(vertProperties, triVerts, MIN_TRIANGLE_AREA_MM2)
      triVerts = cleaned.triVerts
    }

    const finalEdges = analyzeTriangleMeshEdges(triVerts)
    if (
      finalEdges.boundaryEdgeCount > 0 ||
      finalEdges.nonManifoldEdgeCount > 0 ||
      triVerts.length < 9
    ) {
      return {
        geometry: null,
        status: 'failed',
        source: 'unavailable',
        sourceTriangleCount,
        proxyTriangleCount: 0,
        boundaryLoopCount,
        repairedLoops,
      }
    }

    const geometry = buffersToRenderGeometry(vertProperties, triVerts)
    return {
      geometry,
      status: 'ready',
      source: repairedLoops > 0 ? 'lightweight-repair' : 'lightweight-repair',
      sourceTriangleCount,
      proxyTriangleCount: Math.floor(geometry.attributes.position.count / 3),
      boundaryLoopCount,
      repairedLoops,
    }
  } finally {
    positionOnly.dispose()
  }
}
