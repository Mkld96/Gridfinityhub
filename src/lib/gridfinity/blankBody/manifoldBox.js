import { computeMeshSignedVolumeMm3 } from './meshMeshSummary.js'

/**
 * Axis-aligned box Manifold, centered at (cx, cy, cz) in mm.
 */
export function createAxisAlignedBox(
  wasm,
  widthMm,
  heightMm,
  depthMm,
  centerX,
  centerY,
  centerZ,
) {
  const { Manifold } = wasm
  return Manifold.cube([widthMm, heightMm, depthMm], true).translate(
    centerX,
    centerY,
    centerZ,
  )
}

export function assertManifoldValid(wasm, manifold, context) {
  const status = manifold.status?.() ?? 'NoError'
  if (status === 'NoError') {
    return
  }

  manifold.delete?.()
  const error = new wasm.ManifoldError(status)
  error.message = `${context}: Manifold status ${status}`
  throw error
}

export function unionManifoldParts(wasm, parts) {
  const { Manifold } = wasm
  if (parts.length === 0) {
    throw new Error('Cannot union empty manifold list.')
  }

  if (parts.length === 1) {
    return parts[0]
  }

  const result = Manifold.union(parts)
  for (const part of parts) {
    part.delete?.()
  }
  return result
}

export function unionManifoldPair(wasm, a, b) {
  return unionManifoldParts(wasm, [a, b])
}

/**
 * Rebuild a manifold from its mesh to drop coplanar duplicate triangles introduced
 * by boolean union (e.g. squircle body top ∩ rectangular lip seat).
 */
export function repairManifoldMeshDuplicates(wasm, manifold) {
  const mesh = manifold.getMesh()
  const repaired = wasm.Manifold.ofMesh(mesh)
  const status = repaired.status?.() ?? 'NoError'
  if (status !== 'NoError') {
    repaired.delete?.()
    return manifold
  }

  manifold.delete?.()
  return repaired
}

export function intersectManifoldPair(wasm, a, b) {
  const { Manifold } = wasm
  return Manifold.intersection([a, b])
}

export function measureManifoldSolidIntersection(wasm, a, b, context) {
  const intersection = intersectManifoldPair(wasm, a, b)
  assertManifoldValid(wasm, intersection, `${context} intersection`)

  const empty =
    typeof intersection.isEmpty === 'function' && intersection.isEmpty()
  const mesh = intersection.getMesh()
  const triangleCount = mesh.triVerts.length / 3
  const signedVolumeMm3 = computeMeshSignedVolumeMm3(mesh)
  const volumeMm3 = Math.abs(signedVolumeMm3)

  intersection.delete?.()

  return {
    empty,
    triangleCount,
    signedVolumeMm3,
    volumeMm3,
  }
}

export function subtractManifold(minuend, subtrahend) {
  const result = minuend.subtract(subtrahend)
  minuend.delete?.()
  subtrahend.delete?.()
  return result
}

export function sumMeshTriangleCounts(wasm, manifolds) {
  let total = 0
  for (const manifold of manifolds) {
    const mesh = manifold.getMesh()
    total += mesh.triVerts.length / 3
  }
  return total
}
