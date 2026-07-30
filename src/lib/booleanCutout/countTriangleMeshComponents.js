/**
 * Count connected components in a triangle mesh via edge-adjacency (manifold edges only).
 */
export function countTriangleMeshComponents(triVerts) {
  const triangleCount = triVerts.length / 3
  if (triangleCount === 0) {
    return 0
  }

  const edgeToTriangles = new Map()

  for (let t = 0; t < triangleCount; t += 1) {
    const base = t * 3
    const a = triVerts[base]
    const b = triVerts[base + 1]
    const c = triVerts[base + 2]
    linkTriangle(edgeToTriangles, a, b, t)
    linkTriangle(edgeToTriangles, b, c, t)
    linkTriangle(edgeToTriangles, c, a, t)
  }

  const triangleParent = new Int32Array(triangleCount)
  for (let i = 0; i < triangleCount; i += 1) {
    triangleParent[i] = i
  }

  function find(index) {
    let root = index
    while (triangleParent[root] !== root) {
      root = triangleParent[root]
    }
    let current = index
    while (triangleParent[current] !== root) {
      const next = triangleParent[current]
      triangleParent[current] = root
      current = next
    }
    return root
  }

  function union(a, b) {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA === rootB) {
      return
    }
    triangleParent[rootB] = rootA
  }

  for (const triangles of edgeToTriangles.values()) {
    if (triangles.length !== 2) {
      continue
    }
    union(triangles[0], triangles[1])
  }

  const roots = new Set()
  for (let t = 0; t < triangleCount; t += 1) {
    roots.add(find(t))
  }

  return roots.size
}

function linkTriangle(edgeToTriangles, i, j, triangleIndex) {
  const lo = i < j ? i : j
  const hi = i < j ? j : i
  const key = `${lo}:${hi}`
  const list = edgeToTriangles.get(key)
  if (list) {
    list.push(triangleIndex)
  } else {
    edgeToTriangles.set(key, [triangleIndex])
  }
}
