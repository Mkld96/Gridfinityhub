import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import { detectBoundaryLoops } from './boundaryLoopAnalysis.js'
import { getRepairLimitsForModel } from './smallHoleRepairLimits.js'
import {
  createCutterPreparationError,
  classifyMeshPreparationFailure,
  UNSAFE_OPEN_BOUNDARIES_MESSAGE,
} from './cutterPreparationErrors.js'
import {
  referenceNormalForLoopEdge,
  triangulatePlanarLoopFill,
} from './planarLoopTriangulation.js'

function evaluateLoopSafety(loop, limits) {
  if (!loop.closed) {
    return { safe: false, reason: 'loop is not closed' }
  }
  if (loop.branched) {
    return { safe: false, reason: 'loop has branches' }
  }
  if (loop.vertexCount < limits.minLoopVertices) {
    return { safe: false, reason: 'loop is too small' }
  }
  if (loop.vertexCount > limits.maxLoopVertices) {
    return { safe: false, reason: 'loop has too many vertices' }
  }
  if (loop.perimeter > limits.maxPerimeterMm) {
    return { safe: false, reason: 'loop perimeter exceeds limit' }
  }
  if (loop.bboxDiagonal > limits.maxLoopBboxDiagonalMm) {
    return { safe: false, reason: 'loop bounding box is too large' }
  }
  if (!loop.plane) {
    return { safe: false, reason: 'loop plane is unreliable' }
  }
  if (loop.planarityError > limits.maxPlanarityErrorMm) {
    return { safe: false, reason: 'loop is not planar enough' }
  }

  return { safe: true, reason: null }
}

function pickNextRepairableLoop(loops, limits, rejectedLoops) {
  let candidate = null

  for (const loop of loops) {
    const safety = evaluateLoopSafety(loop, limits)
    if (!safety.safe) {
      rejectedLoops.push({
        vertexCount: loop.vertexCount,
        perimeter: loop.perimeter,
        planarityError: loop.planarityError,
        reason: safety.reason,
      })
      continue
    }

    if (!candidate || loop.perimeter < candidate.perimeter) {
      candidate = loop
    }
  }

  return candidate
}

function buildBoundaryFailureDiagnostics(vertProperties, triVerts, limits) {
  const { loops, boundaryEdgeCount } = detectBoundaryLoops(vertProperties, triVerts)

  let repairableLoopCount = 0
  let unsafeLoopCount = 0
  const edgeCounts = []
  const perimeters = []

  for (const loop of loops) {
    const edgeCount = loop.edgeKeys?.length ?? loop.vertexCount ?? 0
    edgeCounts.push(edgeCount)
    if (Number.isFinite(loop.perimeter)) {
      perimeters.push(loop.perimeter)
    }

    const safety = evaluateLoopSafety(loop, limits)
    if (safety.safe) {
      repairableLoopCount += 1
    } else {
      unsafeLoopCount += 1
    }
  }

  return {
    boundaryLoopCount: loops.length,
    repairableLoopCount,
    unsafeLoopCount,
    largestBoundaryLoopEdgeCount: edgeCounts.length
      ? Math.max(...edgeCounts)
      : 0,
    largestBoundaryLoopPerimeter: perimeters.length ? Math.max(...perimeters) : 0,
    smallestBoundaryLoopPerimeter: perimeters.length ? Math.min(...perimeters) : 0,
    openEdgeCount: boundaryEdgeCount,
  }
}

function logExactCutterPreparationFailed(error, boundaryDiagnostics) {
  if (!(import.meta.env?.DEV || import.meta.env?.VITE_GRIDFINITY_DIAGNOSTICS === '1')) {
    return
  }

  console.warn('[exact-cutter] preparation-failed', {
    code: error.code ?? null,
    message: error.message,
    ...boundaryDiagnostics,
    nonManifoldEdgeCount:
      error.repairReport?.nonManifoldEdgesAfterRepair ??
      error.diagnostics?.nonManifoldEdgeCount ??
      null,
  })
}

/**
 * Fill only small, simple, planar boundary loops on the cutter clone.
 */
export function repairSmallBoundaryLoops(
  vertProperties,
  triVerts,
  { boundingBoxDiagonal },
) {
  const limits = getRepairLimitsForModel(boundingBoxDiagonal)
  const beforeEdges = analyzeTriangleMeshEdges(triVerts)

  let workingVerts = vertProperties
  let workingTris = triVerts
  let addedTriangleCount = 0
  const rejectedLoops = []
  let repairedLoops = 0
  let totalBoundaryLoops = 0

  for (let pass = 0; pass < 256; pass += 1) {
    const { loops, boundaryEdgeCount } = detectBoundaryLoops(
      workingVerts,
      workingTris,
    )
    totalBoundaryLoops = Math.max(totalBoundaryLoops, loops.length)

    if (boundaryEdgeCount === 0) {
      break
    }

    const loop = pickNextRepairableLoop(loops, limits, rejectedLoops)
    if (!loop) {
      break
    }

    const refNormal = referenceNormalForLoopEdge(
      workingVerts,
      workingTris,
      loop.edgeKeys[0],
    )

    try {
      const fill = triangulatePlanarLoopFill(
        workingVerts,
        workingTris,
        loop.vertices,
        loop.plane,
        refNormal,
      )

      if (fill.filledAreaMm2 > limits.maxAreaMm2) {
        rejectedLoops.push({
          vertexCount: loop.vertexCount,
          perimeter: loop.perimeter,
          planarityError: loop.planarityError,
          reason: 'filled area exceeds limit',
        })
        break
      }

      const afterFill = analyzeTriangleMeshEdges(fill.triVerts)
      if (afterFill.nonManifoldEdgeCount > 0) {
        rejectedLoops.push({
          vertexCount: loop.vertexCount,
          perimeter: loop.perimeter,
          planarityError: loop.planarityError,
          reason: 'fill would create non-manifold edges',
        })
        break
      }

      workingVerts = fill.vertProperties
      workingTris = fill.triVerts
      addedTriangleCount += fill.addedTriangleCount
      repairedLoops += 1
    } catch (error) {
      rejectedLoops.push({
        vertexCount: loop.vertexCount,
        perimeter: loop.perimeter,
        planarityError: loop.planarityError,
        reason: error.message ?? 'triangulation failed',
      })
      break
    }
  }

  const afterEdges = analyzeTriangleMeshEdges(workingTris)
  const boundaryDiagnostics = buildBoundaryFailureDiagnostics(
    workingVerts,
    workingTris,
    limits,
  )

  const report = {
    totalBoundaryLoops,
    repairedLoops,
    rejectedLoops,
    addedTriangleCount,
    boundaryEdgesBeforeRepair: beforeEdges.boundaryEdgeCount,
    boundaryEdgesAfterRepair: afterEdges.boundaryEdgeCount,
    nonManifoldEdgesAfterRepair: afterEdges.nonManifoldEdgeCount,
    repairLimits: limits,
    boundaryDiagnostics,
  }

  if (
    afterEdges.boundaryEdgeCount > 0 ||
    afterEdges.nonManifoldEdgeCount > 0
  ) {
    const code = classifyMeshPreparationFailure(afterEdges)
    const message =
      code === 'UNSAFE_OPEN_BOUNDARIES'
        ? UNSAFE_OPEN_BOUNDARIES_MESSAGE
        : afterEdges.nonManifoldEdgeCount > 0
          ? 'Cutter mesh has non-manifold edges after repair.'
          : 'Cutter mesh could not be prepared for boolean cutout generation.'

    const error = createCutterPreparationError(code, message, {
      repairReport: report,
      boundaryDiagnostics,
      diagnostics: {
        boundaryEdgeCount: afterEdges.boundaryEdgeCount,
        nonManifoldEdgeCount: afterEdges.nonManifoldEdgeCount,
        repairReport: report,
      },
    })

    logExactCutterPreparationFailed(error, boundaryDiagnostics)
    throw error
  }

  return {
    vertProperties: workingVerts,
    triVerts: workingTris,
    report,
    userNotice:
      repairedLoops > 0
        ? `This STL contains small holes. GridfinityHub repaired ${repairedLoops} small opening${repairedLoops === 1 ? '' : 's'} for cutout generation.`
        : null,
  }
}

export { evaluateLoopSafety, buildBoundaryFailureDiagnostics }
