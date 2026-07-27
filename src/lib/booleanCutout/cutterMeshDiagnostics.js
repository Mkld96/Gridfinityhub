/**
 * Classify undirected mesh edges by triangle incidence count.
 */
export function analyzeTriangleMeshEdges(triVerts) {
  const edgeUse = new Map()

  for (let t = 0; t < triVerts.length; t += 3) {
    const a = triVerts[t]
    const b = triVerts[t + 1]
    const c = triVerts[t + 2]
    addEdge(edgeUse, a, b)
    addEdge(edgeUse, b, c)
    addEdge(edgeUse, c, a)
  }

  let boundaryEdgeCount = 0
  let manifoldEdgeCount = 0
  let nonManifoldEdgeCount = 0

  for (const count of edgeUse.values()) {
    if (count === 1) {
      boundaryEdgeCount += 1
    } else if (count === 2) {
      manifoldEdgeCount += 1
    } else if (count > 2) {
      nonManifoldEdgeCount += 1
    }
  }

  return {
    boundaryEdgeCount,
    manifoldEdgeCount,
    nonManifoldEdgeCount,
  }
}

function addEdge(edgeUse, i, j) {
  const lo = i < j ? i : j
  const hi = i < j ? j : i
  const key = `${lo}:${hi}`
  edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1)
}

export function formatCutterDiagnostics(diagnostics) {
  if (!diagnostics) {
    return ''
  }

  return [
    `original vertices=${diagnostics.originalVertexCount}`,
    `welded vertices=${diagnostics.weldedVertexCount}`,
    `triangles=${diagnostics.triangleCount}`,
    `indexed input=${diagnostics.wasIndexed ? 'yes' : 'no'}`,
    diagnostics.chosenTolerance != null
      ? `chosen tolerance=${diagnostics.chosenTolerance}`
      : null,
    `removed degenerate triangles=${diagnostics.removedDegenerateTriangleCount}`,
    `boundary edges=${diagnostics.boundaryEdgeCount}`,
    `non-manifold edges=${diagnostics.nonManifoldEdgeCount}`,
    diagnostics.manifoldStatus
      ? `manifold status=${diagnostics.manifoldStatus}`
      : null,
    diagnostics.manifoldErrorCode
      ? `manifold error=${diagnostics.manifoldErrorCode}`
      : null,
    formatWeldAttempts(diagnostics.weldAttempts),
    formatRepairReport(diagnostics.repairReport),
  ]
    .filter(Boolean)
    .join(', ')
}

function formatWeldAttempts(weldAttempts) {
  if (!weldAttempts?.length) {
    return null
  }

  return `weld attempts=[${weldAttempts
    .map(
      (a) =>
        `t=${a.tolerance}:v=${a.weldedVertexCount},deg=${a.removedDegenerateTriangleCount},b=${a.boundaryEdgeCount},nm=${a.nonManifoldEdgeCount}`,
    )
    .join(' | ')}]`
}

export function formatRepairReport(repairReport) {
  if (!repairReport) {
    return null
  }

  const rejected =
    repairReport.rejectedLoops?.length > 0
      ? `rejected loops=${repairReport.rejectedLoops.length}`
      : 'rejected loops=0'

  return [
    `repair loops total=${repairReport.totalBoundaryLoops}`,
    `repaired=${repairReport.repairedLoops}`,
    rejected,
    `added triangles=${repairReport.addedTriangleCount}`,
    `boundary before=${repairReport.boundaryEdgesBeforeRepair}`,
    `boundary after=${repairReport.boundaryEdgesAfterRepair}`,
    `non-manifold after=${repairReport.nonManifoldEdgesAfterRepair}`,
  ].join(', ')
}
