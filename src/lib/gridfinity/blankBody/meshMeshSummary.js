import { analyzeTriangleMeshEdges } from '../../booleanCutout/cutterMeshDiagnostics.js'

export function countMeshTriangles(mesh) {
  if (!mesh?.triVerts) {
    return 0
  }
  return mesh.triVerts.length / 3
}

export function countDuplicateTriangles(mesh) {
  const { triVerts, vertProperties, numProp = 3 } = mesh
  if (!triVerts?.length || !vertProperties?.length) {
    return 0
  }

  const seen = new Set()
  let duplicates = 0

  for (let t = 0; t < triVerts.length; t += 3) {
    const key = triangleVertexKey(
      vertProperties,
      numProp,
      triVerts[t],
      triVerts[t + 1],
      triVerts[t + 2],
    )
    if (seen.has(key)) {
      duplicates += 1
    } else {
      seen.add(key)
    }
  }

  return duplicates
}

function triangleVertexKey(vertProperties, numProp, ia, ib, ic) {
  const verts = [
    vertexKey(vertProperties, numProp, ia),
    vertexKey(vertProperties, numProp, ib),
    vertexKey(vertProperties, numProp, ic),
  ]
  verts.sort()
  return verts.join('|')
}

function vertexKey(vertProperties, numProp, index) {
  const o = index * numProp
  return `${vertProperties[o].toFixed(4)},${vertProperties[o + 1].toFixed(4)},${vertProperties[o + 2].toFixed(4)}`
}

export function summarizeManifoldMesh(mesh) {
  const edges = analyzeTriangleMeshEdges(mesh.triVerts)
  return {
    triangleCount: countMeshTriangles(mesh),
    duplicateTriangleCount: countDuplicateTriangles(mesh),
    boundaryEdgeCount: edges.boundaryEdgeCount,
    nonManifoldEdgeCount: edges.nonManifoldEdgeCount,
  }
}

export function assertClosedMeshSummary(summary, context) {
  if (summary.boundaryEdgeCount !== 0) {
    throw new Error(
      `${context}: expected 0 boundary edges, got ${summary.boundaryEdgeCount}`,
    )
  }
  if (summary.nonManifoldEdgeCount !== 0) {
    throw new Error(
      `${context}: expected 0 non-manifold edges, got ${summary.nonManifoldEdgeCount}`,
    )
  }
  if (summary.duplicateTriangleCount !== 0) {
    throw new Error(
      `${context}: expected 0 duplicate triangles, got ${summary.duplicateTriangleCount}`,
    )
  }
}

/** Signed volume (mm³) from a Manifold mesh payload (Y-up). */
export function computeMeshSignedVolumeMm3(mesh, numProp = 3) {
  const { vertProperties, triVerts } = mesh
  if (!vertProperties?.length || !triVerts?.length) {
    return 0
  }

  let volume = 0

  for (let t = 0; t < triVerts.length; t += 3) {
    const ax = triVerts[t] * numProp
    const bx = triVerts[t + 1] * numProp
    const cx = triVerts[t + 2] * numProp

    const ax0 = vertProperties[ax]
    const ay0 = vertProperties[ax + 1]
    const az0 = vertProperties[ax + 2]
    const bx0 = vertProperties[bx]
    const by0 = vertProperties[bx + 1]
    const bz0 = vertProperties[bx + 2]
    const cx0 = vertProperties[cx]
    const cy0 = vertProperties[cx + 1]
    const cz0 = vertProperties[cx + 2]

    volume +=
      (ax0 * (by0 * cz0 - bz0 * cy0) +
        ay0 * (bz0 * cx0 - bx0 * cz0) +
        az0 * (bx0 * cy0 - by0 * cx0)) /
      6
  }

  return volume
}
