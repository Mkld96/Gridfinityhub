import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import { computeMeshSignedVolumeMm3 } from '../gridfinity/blankBody/meshMeshSummary.js'

const DEFAULT_MIN_TRIANGLE_AREA_MM2 = 1e-10

function triangleAreaSquared(vertProperties, ia, ib, ic) {
  const ax = vertProperties[ia * 3]
  const ay = vertProperties[ia * 3 + 1]
  const az = vertProperties[ia * 3 + 2]
  const bx = vertProperties[ib * 3]
  const by = vertProperties[ib * 3 + 1]
  const bz = vertProperties[ib * 3 + 2]
  const cx = vertProperties[ic * 3]
  const cy = vertProperties[ic * 3 + 1]
  const cz = vertProperties[ic * 3 + 2]
  const ex1 = bx - ax
  const ey1 = by - ay
  const ez1 = bz - az
  const ex2 = cx - ax
  const ey2 = cy - ay
  const ez2 = cz - az
  const cpx = ey1 * ez2 - ez1 * ey2
  const cpy = ez1 * ex2 - ex1 * ez2
  const cpz = ex1 * ey2 - ey1 * ex2
  return cpx * cpx + cpy * cpy + cpz * cpz
}

function sortedTriangleKey(ia, ib, ic) {
  return ia < ib
    ? ib < ic
      ? `${ia},${ib},${ic}`
      : ia < ic
        ? `${ia},${ic},${ib}`
        : `${ic},${ia},${ib}`
    : ic < ib
      ? `${ic},${ib},${ia}`
      : ib < ia
        ? `${ib},${ia},${ic}`
        : `${ic},${ia},${ib}`
}

function orientedTriangleKey(ia, ib, ic) {
  return `${ia},${ib},${ic}`
}

function countDisconnectedComponents(triVerts) {
  const adj = new Map()
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, new Set())
    adj.get(a).add(b)
  }

  for (let t = 0; t < triVerts.length; t += 3) {
    const a = triVerts[t]
    const b = triVerts[t + 1]
    const c = triVerts[t + 2]
    link(a, b)
    link(b, a)
    link(b, c)
    link(c, b)
    link(c, a)
    link(a, c)
  }

  const seen = new Set()
  let components = 0
  for (const start of adj.keys()) {
    if (seen.has(start)) continue
    components += 1
    const queue = [start]
    seen.add(start)
    while (queue.length > 0) {
      const vertex = queue.pop()
      for (const neighbor of adj.get(vertex) ?? []) {
        if (!seen.has(neighbor)) {
          seen.add(neighbor)
          queue.push(neighbor)
        }
      }
    }
  }

  return components
}

function countInconsistentWindingPairs(triVerts) {
  const oriented = new Map()
  let inconsistentWindingCount = 0

  for (let t = 0; t < triVerts.length; t += 3) {
    const ia = triVerts[t]
    const ib = triVerts[t + 1]
    const ic = triVerts[t + 2]
    const sorted = sortedTriangleKey(ia, ib, ic)
    const orientedKey = orientedTriangleKey(ia, ib, ic)
    const previous = oriented.get(sorted)
    if (previous == null) {
      oriented.set(sorted, orientedKey)
      continue
    }
    if (previous !== orientedKey) {
      inconsistentWindingCount += 1
    }
  }

  return inconsistentWindingCount
}

/**
 * Full topology report for voxel shell meshes (diagnostics + validation).
 */
export function analyzeVoxelShellTopology(geometry) {
  const position = geometry?.attributes?.position
  const index = geometry?.getIndex?.()
  if (!position || !index || index.count < 3) {
    return {
      vertexCount: position?.count ?? 0,
      triangleCount: 0,
      boundaryEdgeCount: 0,
      nonManifoldEdgeCount: 0,
      duplicateTriangleCount: 0,
      degenerateTriangleCount: 0,
      inconsistentWindingCount: 0,
      disconnectedComponentCount: 0,
      isValidManifoldShell: false,
    }
  }

  const triVerts = new Uint32Array(index.count)
  for (let i = 0; i < index.count; i += 1) {
    triVerts[i] = index.getX(i)
  }
  const vertProperties = position.array

  const edges = analyzeTriangleMeshEdges(triVerts)
  let duplicateTriangleCount = 0
  let degenerateTriangleCount = 0
  const seen = new Map()

  for (let t = 0; t < triVerts.length; t += 3) {
    const ia = triVerts[t]
    const ib = triVerts[t + 1]
    const ic = triVerts[t + 2]

    if (
      triangleAreaSquared(vertProperties, ia, ib, ic) <=
      DEFAULT_MIN_TRIANGLE_AREA_MM2
    ) {
      degenerateTriangleCount += 1
    }

    const sorted = sortedTriangleKey(ia, ib, ic)
    if (seen.has(sorted)) {
      duplicateTriangleCount += 1
    } else {
      seen.set(sorted, orientedTriangleKey(ia, ib, ic))
    }
  }

  const inconsistentWindingCount = countInconsistentWindingPairs(triVerts)

  return {
    vertexCount: position.count,
    triangleCount: triVerts.length / 3,
    boundaryEdgeCount: edges.boundaryEdgeCount,
    nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
    duplicateTriangleCount,
    degenerateTriangleCount,
    inconsistentWindingCount,
    disconnectedComponentCount: countDisconnectedComponents(triVerts),
    isValidManifoldShell:
      edges.boundaryEdgeCount === 0 &&
      edges.nonManifoldEdgeCount === 0 &&
      degenerateTriangleCount === 0 &&
      duplicateTriangleCount === 0 &&
      inconsistentWindingCount === 0,
  }
}

/**
 * Remove degenerate, duplicate, and opposite-winding triangles from indexed geometry.
 */
export function cleanVoxelShellGeometry(geometry, minTriangleAreaMm2 = DEFAULT_MIN_TRIANGLE_AREA_MM2) {
  const position = geometry.attributes.position
  const index = geometry.getIndex()
  if (!position || !index) {
    return {
      geometry,
      removedDegenerateTriangleCount: 0,
      removedDuplicateTriangleCount: 0,
      removedOppositeWindingTriangleCount: 0,
    }
  }

  const kept = []
  const seen = new Map()
  let removedDegenerateTriangleCount = 0
  let removedDuplicateTriangleCount = 0
  let removedOppositeWindingTriangleCount = 0

  for (let t = 0; t < index.count; t += 3) {
    const ia = index.getX(t)
    const ib = index.getX(t + 1)
    const ic = index.getX(t + 2)

    if (
      triangleAreaSquared(position.array, ia, ib, ic) <= minTriangleAreaMm2
    ) {
      removedDegenerateTriangleCount += 1
      continue
    }

    const sorted = sortedTriangleKey(ia, ib, ic)
    const oriented = orientedTriangleKey(ia, ib, ic)
    const previous = seen.get(sorted)
    if (previous != null) {
      if (previous === oriented) {
        removedDuplicateTriangleCount += 1
      } else {
        removedOppositeWindingTriangleCount += 1
      }
      continue
    }

    seen.set(sorted, oriented)
    kept.push(ia, ib, ic)
  }

  if (kept.length === index.count) {
    return {
      geometry,
      removedDegenerateTriangleCount: 0,
      removedDuplicateTriangleCount: 0,
      removedOppositeWindingTriangleCount: 0,
    }
  }

  geometry.setIndex(kept)
  geometry.index.needsUpdate = true

  return {
    geometry,
    removedDegenerateTriangleCount,
    removedDuplicateTriangleCount,
    removedOppositeWindingTriangleCount,
  }
}

/**
 * Marching-cubes tables emit inward-facing solids for our SDF sign convention.
 * Flip winding when signed volume is negative so Manifold treats the cutter as solid.
 */
export function ensurePositiveSolidOrientation(geometry) {
  const position = geometry?.attributes?.position
  const index = geometry?.getIndex?.()
  if (!position || !index || index.count < 3) {
    return { flippedTriangleWinding: false, signedVolumeMm3: 0 }
  }

  const triVerts = new Uint32Array(index.count)
  for (let i = 0; i < index.count; i += 1) {
    triVerts[i] = index.getX(i)
  }

  let signedVolumeMm3 = computeMeshSignedVolumeMm3({
    vertProperties: position.array,
    triVerts,
  })

  if (signedVolumeMm3 >= 0) {
    return { flippedTriangleWinding: false, signedVolumeMm3 }
  }

  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t)
    const b = index.getX(t + 1)
    const c = index.getX(t + 2)
    index.setXYZ(t, a, c, b)
  }
  index.needsUpdate = true
  signedVolumeMm3 = -signedVolumeMm3

  return { flippedTriangleWinding: true, signedVolumeMm3 }
}

export function logOuterShellTopologyInvalid(topology) {
  console.error('[outer-shell-topology-invalid]', {
    boundaryEdgeCount: topology.boundaryEdgeCount,
    nonManifoldEdgeCount: topology.nonManifoldEdgeCount,
    duplicateTriangleCount: topology.duplicateTriangleCount,
    degenerateTriangleCount: topology.degenerateTriangleCount,
    inconsistentWindingCount: topology.inconsistentWindingCount,
    disconnectedComponentCount: topology.disconnectedComponentCount,
    vertexCount: topology.vertexCount,
    triangleCount: topology.triangleCount,
  })
}
