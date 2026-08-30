function initBounds() {
  return {
    min: { x: Infinity, y: Infinity, z: Infinity },
    max: { x: -Infinity, y: -Infinity, z: -Infinity },
  }
}

function expandBounds(bounds, x, y, z) {
  if (x < bounds.min.x) bounds.min.x = x
  if (y < bounds.min.y) bounds.min.y = y
  if (z < bounds.min.z) bounds.min.z = z
  if (x > bounds.max.x) bounds.max.x = x
  if (y > bounds.max.y) bounds.max.y = y
  if (z > bounds.max.z) bounds.max.z = z
}

function boundsValid(bounds) {
  return (
    Number.isFinite(bounds.min.x) &&
    Number.isFinite(bounds.max.x) &&
    bounds.max.x >= bounds.min.x
  )
}

function intersectsBounds(a, b) {
  if (!boundsValid(a) || !boundsValid(b)) {
    return false
  }
  return (
    a.min.x <= b.max.x &&
    a.max.x >= b.min.x &&
    a.min.y <= b.max.y &&
    a.max.y >= b.min.y &&
    a.min.z <= b.max.z &&
    a.max.z >= b.min.z
  )
}

function intersectionVolumeMm3(a, b) {
  if (!intersectsBounds(a, b)) {
    return 0
  }
  const dx = Math.max(0, Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x))
  const dy = Math.max(0, Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y))
  const dz = Math.max(0, Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z))
  return dx * dy * dz
}

export function serializeBoundsPlain(bounds) {
  if (!boundsValid(bounds)) {
    return null
  }
  return {
    min: { ...bounds.min },
    max: { ...bounds.max },
  }
}

export function computeTriangleMeshBounds(mesh) {
  const bounds = initBounds()
  const verts = mesh?.vertProperties
  if (!verts?.length) {
    return bounds
  }
  for (let i = 0; i < verts.length; i += 3) {
    expandBounds(bounds, verts[i], verts[i + 1], verts[i + 2])
  }
  return bounds
}

export function computeBlankBoundsFromBlock(block) {
  const halfW = (block?.widthMm ?? 0) / 2
  const halfD = (block?.depthMm ?? 0) / 2
  const minY = block?.baseHeightMm ?? 0
  const maxY =
    minY + (block?.wallHeightMm ?? 0) + (block?.lipHeightMm ?? 0)
  return {
    min: { x: -halfW, y: minY, z: -halfD },
    max: { x: halfW, y: maxY, z: halfD },
  }
}

export function mergeTriangleMeshBounds(cutters = []) {
  const merged = initBounds()
  for (const cutter of cutters) {
    const bounds = computeTriangleMeshBounds(cutter)
    if (!boundsValid(bounds)) {
      continue
    }
    expandBounds(merged, bounds.min.x, bounds.min.y, bounds.min.z)
    expandBounds(merged, bounds.max.x, bounds.max.y, bounds.max.z)
  }
  return merged
}

/**
 * @param {{ block: object, cutters: object[] }} jobInput
 */
export function computeCutoutOverlapSummary(jobInput) {
  const cutterBounds = mergeTriangleMeshBounds(jobInput?.cutters ?? [])
  const blankBounds = computeBlankBoundsFromBlock(jobInput?.block ?? {})
  const boundsOverlap = intersectsBounds(cutterBounds, blankBounds)
  const intersectionVolume = boundsOverlap
    ? intersectionVolumeMm3(cutterBounds, blankBounds)
    : 0

  return {
    boundsOverlap,
    intersectionVolume,
    removedVolume: null,
    cutterBounds,
    blankBounds,
  }
}

export function isCutoutRequiredFromOverlapSummary(summary) {
  return Boolean(
    summary?.boundsOverlap &&
      Number.isFinite(summary.intersectionVolume) &&
      summary.intersectionVolume > 0,
  )
}

export function isCutoutRequiredFromJobInput(jobInput) {
  return isCutoutRequiredFromOverlapSummary(computeCutoutOverlapSummary(jobInput))
}
