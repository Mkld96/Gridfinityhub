import { GRIDFINITY_UNDERSIDE_PROFILE } from './undersideProfileParams.js'
import { createAxisAlignedBox } from './manifoldBox.js'

/**
 * Solid insert block with a flat interior floor at baseHeightMm.
 * Extends slightly below the floor for a hidden union with underside cells.
 */
export function buildGridfinityInsertBodyManifold(
  wasm,
  { widthMm, depthMm, baseHeightMm, wallHeightMm },
) {
  const floorY = baseHeightMm
  const overlap = GRIDFINITY_UNDERSIDE_PROFILE.bodyUnionOverlapMm
  const heightMm = wallHeightMm + overlap
  const centerY = floorY + wallHeightMm / 2 - overlap / 2

  return createAxisAlignedBox(
    wasm,
    widthMm,
    heightMm,
    depthMm,
    0,
    centerY,
    0,
  )
}
