import * as THREE from 'three'

const _vA = new THREE.Vector3()
const _vB = new THREE.Vector3()

/**
 * Undirected boundary edges (count === 1 in the indexed mesh).
 */
export function collectBoundaryEdges(triVerts) {
  const edgeInfo = new Map()

  for (let t = 0; t < triVerts.length; t += 3) {
    const a = triVerts[t]
    const b = triVerts[t + 1]
    const c = triVerts[t + 2]
    registerEdge(edgeInfo, a, b, t)
    registerEdge(edgeInfo, b, c, t)
    registerEdge(edgeInfo, c, a, t)
  }

  const boundary = []
  for (const [key, info] of edgeInfo.entries()) {
    if (info.count === 1) {
      const [lo, hi] = key.split(':').map(Number)
      boundary.push({
        a: lo,
        b: hi,
        triangleIndex: info.triangleIndex,
      })
    }
  }

  return { boundaryEdges: boundary, edgeInfo }
}

function registerEdge(edgeInfo, i, j, triangleIndex) {
  const lo = i < j ? i : j
  const hi = i < j ? j : i
  const key = `${lo}:${hi}`
  const existing = edgeInfo.get(key)
  if (existing) {
    existing.count += 1
  } else {
    edgeInfo.set(key, { count: 1, triangleIndex })
  }
}

/**
 * Group boundary edges into ordered loops with topology metrics.
 */
export function detectBoundaryLoops(vertProperties, triVerts) {
  const { boundaryEdges } = collectBoundaryEdges(triVerts)
  const adjacency = new Map()

  for (const edge of boundaryEdges) {
    addNeighbor(adjacency, edge.a, edge.b)
    addNeighbor(adjacency, edge.b, edge.a)
  }

  const usedEdges = new Set()
  const loops = []

  for (const edge of boundaryEdges) {
    const startKey = edgeKey(edge.a, edge.b)
    if (usedEdges.has(startKey)) {
      continue
    }

    const loop = traceBoundaryLoop(edge.a, edge.b, adjacency, usedEdges)
    const metrics = measureLoop(vertProperties, loop)
    loops.push({ ...loop, ...metrics })
  }

  return {
    boundaryEdgeCount: boundaryEdges.length,
    loops,
  }
}

function addNeighbor(adjacency, from, to) {
  if (!adjacency.has(from)) {
    adjacency.set(from, [])
  }
  adjacency.get(from).push(to)
}

function traceBoundaryLoop(startA, startB, adjacency, usedEdges) {
  const vertices = [startA]
  const edgeKeys = []
  let branched = false
  let closed = false

  let prev = startA
  let curr = startB
  markEdge(usedEdges, prev, curr, edgeKeys)
  vertices.push(curr)

  for (let guard = 0; guard < 100000; guard += 1) {
    if (curr === startA) {
      closed = true
      break
    }

    const neighbors = (adjacency.get(curr) ?? []).filter((n) => n !== prev)
    if (neighbors.length !== 1) {
      branched = true
      break
    }

    prev = curr
    curr = neighbors[0]

    const key = edgeKey(prev, curr)
    if (usedEdges.has(key)) {
      closed = curr === startA
      if (!closed) {
        branched = true
      }
      break
    }

    markEdge(usedEdges, prev, curr, edgeKeys)
    if (curr !== startA) {
      vertices.push(curr)
    }
  }

  return {
    vertices,
    edgeKeys,
    closed,
    branched,
    vertexCount: vertices.length,
  }
}

function markEdge(usedEdges, a, b, edgeKeys) {
  const key = edgeKey(a, b)
  usedEdges.add(key)
  edgeKeys.push(key)
}

function edgeKey(a, b) {
  const lo = a < b ? a : b
  const hi = a < b ? b : a
  return `${lo}:${hi}`
}

function measureLoop(vertProperties, loop) {
  const { vertices, closed } = loop
  let perimeter = 0
  const box = new THREE.Box3()

  for (let i = 0; i < vertices.length; i += 1) {
    readVertex(vertProperties, vertices[i], _vA)
    box.expandByPoint(_vA)
    const next = vertices[(i + 1) % vertices.length]
    if (i === vertices.length - 1 && !closed) {
      break
    }
    readVertex(vertProperties, next, _vB)
    perimeter += _vA.distanceTo(_vB)
  }

  const bboxSize = new THREE.Vector3()
  box.getSize(bboxSize)
  const bboxDiagonal = bboxSize.length()

  const plane = fitLoopPlane(vertProperties, vertices, closed)
  const planarityError = plane
    ? maxPlanarityError(vertProperties, vertices, plane)
    : Number.POSITIVE_INFINITY

  return {
    perimeter,
    bboxDiagonal,
    planarityError,
    plane,
  }
}

function fitLoopPlane(vertProperties, vertices, closed) {
  if (vertices.length < 3) {
    return null
  }

  const normal = new THREE.Vector3()
  const count = closed ? vertices.length : vertices.length - 1

  for (let i = 0; i < count; i += 1) {
    const i0 = vertices[i]
    const i1 = vertices[(i + 1) % vertices.length]
    readVertex(vertProperties, i0, _vA)
    readVertex(vertProperties, i1, _vB)
    normal.x += (_vA.y - _vB.y) * (_vA.z + _vB.z)
    normal.y += (_vA.z - _vB.z) * (_vA.x + _vB.x)
    normal.z += (_vA.x - _vB.x) * (_vA.y + _vB.y)
  }

  if (normal.lengthSq() < 1e-12) {
    return null
  }

  normal.normalize()
  readVertex(vertProperties, vertices[0], _vA)
  const constant = -normal.dot(_vA)
  return { normal, constant }
}

function maxPlanarityError(vertProperties, vertices, plane) {
  let maxError = 0
  for (const index of vertices) {
    readVertex(vertProperties, index, _vA)
    const dist = Math.abs(plane.normal.dot(_vA) + plane.constant)
    if (dist > maxError) {
      maxError = dist
    }
  }
  return maxError
}

export function readVertex(vertProperties, index, target) {
  const base = index * 3
  return target.set(
    vertProperties[base],
    vertProperties[base + 1],
    vertProperties[base + 2],
  )
}

export function triangleNormal(vertProperties, ia, ib, ic, target) {
  readVertex(vertProperties, ia, _vA)
  readVertex(vertProperties, ib, _vB)
  _vB.sub(_vA)
  readVertex(vertProperties, ic, target)
  target.sub(_vA)
  return target.cross(_vB).normalize()
}
