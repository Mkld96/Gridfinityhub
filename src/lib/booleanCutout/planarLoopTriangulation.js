import * as THREE from 'three'
import earcut from 'three/src/extras/lib/earcut.js'
import {
  readVertex,
  triangleNormal,
} from './boundaryLoopAnalysis.js'

const _origin = new THREE.Vector3()
const _u = new THREE.Vector3()
const _v = new THREE.Vector3()
const _normal = new THREE.Vector3()
const _refNormal = new THREE.Vector3()

/**
 * Triangulate a planar loop and append fill triangles to the mesh buffers.
 */
export function triangulatePlanarLoopFill(
  vertProperties,
  triVerts,
  loopVertices,
  plane,
  referenceTriangleNormal,
) {
  buildPlaneBasis(vertProperties, loopVertices[0], plane, _origin, _u, _v)

  const coords2d = []
  for (const index of loopVertices) {
    readVertex(vertProperties, index, _normal)
    _normal.sub(_origin)
    coords2d.push(_normal.dot(_u), _normal.dot(_v))
  }

  if (hasSelfIntersection2d(coords2d, loopVertices.length)) {
    throw new Error('Loop self-intersects in its best-fit plane.')
  }

  const localIndices = earcut(coords2d, undefined, 2)
  if (!localIndices.length) {
    throw new Error('Earcut could not triangulate the loop.')
  }

  const area2d = Math.abs(polygonArea2d(coords2d))
  const newTris = []

  for (let i = 0; i < localIndices.length; i += 3) {
    const ia = loopVertices[localIndices[i]]
    const ib = loopVertices[localIndices[i + 1]]
    const ic = loopVertices[localIndices[i + 2]]

    triangleNormal(vertProperties, ia, ib, ic, _normal)
    if (_normal.lengthSq() < 1e-12) {
      continue
    }
    _normal.normalize()

    let a = ia
    let b = ib
    let c = ic
    if (_normal.dot(referenceTriangleNormal) < 0) {
      b = ic
      c = ib
    }

    newTris.push(a, b, c)
  }

  if (newTris.length === 0) {
    throw new Error('All fill triangles were degenerate.')
  }

  const merged = new Uint32Array(triVerts.length + newTris.length)
  merged.set(triVerts)
  merged.set(newTris, triVerts.length)

  return {
    vertProperties,
    triVerts: merged,
    addedTriangleCount: newTris.length / 3,
    filledAreaMm2: area2d,
  }
}

function buildPlaneBasis(vertProperties, originIndex, plane, origin, u, v) {
  readVertex(vertProperties, originIndex, origin)
  u.set(1, 0, 0)
  if (Math.abs(plane.normal.dot(u)) > 0.9) {
    u.set(0, 1, 0)
  }
  v.crossVectors(plane.normal, u).normalize()
  u.crossVectors(v, plane.normal).normalize()
}

function polygonArea2d(coords2d) {
  let area = 0
  const n = coords2d.length / 2
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n
    const x0 = coords2d[i * 2]
    const y0 = coords2d[i * 2 + 1]
    const x1 = coords2d[j * 2]
    const y1 = coords2d[j * 2 + 1]
    area += x0 * y1 - x1 * y0
  }
  return area * 0.5
}

function hasSelfIntersection2d(coords2d, vertexCount) {
  const n = vertexCount
  for (let i = 0; i < n; i += 1) {
    const i2 = (i + 1) % n
    for (let j = i + 2; j < n; j += 1) {
      if (j === i || j === i2 || (j + 1) % n === i) {
        continue
      }
      const j2 = (j + 1) % n
      if (
        segmentsIntersect2d(
          coords2d[i * 2],
          coords2d[i * 2 + 1],
          coords2d[i2 * 2],
          coords2d[i2 * 2 + 1],
          coords2d[j * 2],
          coords2d[j * 2 + 1],
          coords2d[j2 * 2],
          coords2d[j2 * 2 + 1],
        )
      ) {
        return true
      }
    }
  }
  return false
}

function segmentsIntersect2d(x1, y1, x2, y2, x3, y3, x4, y4) {
  const den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
  if (Math.abs(den) < 1e-12) {
    return false
  }
  const t =
    ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
  const u =
    ((x1 - x3) * (y1 - y2) - (y1 - y3) * (x1 - x2)) / den
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6
}

export function referenceNormalForLoopEdge(vertProperties, triVerts, edgeKey) {
  const [lo, hi] = edgeKey.split(':').map(Number)
  for (let t = 0; t < triVerts.length; t += 3) {
    const a = triVerts[t]
    const b = triVerts[t + 1]
    const c = triVerts[t + 2]
    if (edgeOnTriangle(lo, hi, a, b, c)) {
      return triangleNormal(vertProperties, a, b, c, _refNormal)
    }
  }
  return _refNormal.set(0, 1, 0)
}

function edgeOnTriangle(lo, hi, a, b, c) {
  return (
    (a === lo && b === hi) ||
    (b === lo && c === hi) ||
    (c === lo && a === hi) ||
    (b === lo && a === hi) ||
    (c === lo && b === hi) ||
    (a === lo && c === hi)
  )
}
