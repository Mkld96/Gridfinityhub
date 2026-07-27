/**
 * Axis-aligned bounds from a Manifold getMesh() payload (Y-up).
 */
export function getManifoldMeshBounds(mesh, numProp = 3) {
  const props = mesh.vertProperties
  if (!props?.length) {
    return emptyBounds()
  }

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity

  for (let i = 0; i < props.length; i += numProp) {
    const x = props[i]
    const y = props[i + 1]
    const z = props[i + 2]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }

  if (!Number.isFinite(minX)) {
    return emptyBounds()
  }

  return { minX, maxX, minY, maxY, minZ, maxZ }
}

function emptyBounds() {
  return {
    minX: 0,
    maxX: 0,
    minY: 0,
    maxY: 0,
    minZ: 0,
    maxZ: 0,
  }
}

export function getManifoldMeshBoundsY(mesh, numProp = 3) {
  const bounds = getManifoldMeshBounds(mesh, numProp)
  return { minY: bounds.minY, maxY: bounds.maxY }
}

export function getManifoldBounds(manifold) {
  return getManifoldMeshBounds(manifold.getMesh())
}

export function getManifoldBoundsY(manifold) {
  const bounds = getManifoldBounds(manifold)
  return { minY: bounds.minY, maxY: bounds.maxY }
}

export function computeBoundsIntersectionXZ(a, b) {
  const minX = Math.max(a.minX, b.minX)
  const maxX = Math.min(a.maxX, b.maxX)
  const minZ = Math.max(a.minZ, b.minZ)
  const maxZ = Math.min(a.maxZ, b.maxZ)

  const width = maxX - minX
  const depth = maxZ - minZ

  return {
    overlaps: width > 0 && depth > 0,
    width: Math.max(0, width),
    depth: Math.max(0, depth),
    minX,
    maxX,
    minZ,
    maxZ,
  }
}

export function formatBounds(bounds) {
  return [
    `X[${bounds.minX.toFixed(3)}, ${bounds.maxX.toFixed(3)}]`,
    `Y[${bounds.minY.toFixed(3)}, ${bounds.maxY.toFixed(3)}]`,
    `Z[${bounds.minZ.toFixed(3)}, ${bounds.maxZ.toFixed(3)}]`,
  ].join(' ')
}
