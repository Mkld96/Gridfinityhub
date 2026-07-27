import { createRoundedGridfinityFoot } from './createRoundedGridfinityFoot.js'

/** Build one foot Manifold at a grid cell center (cell-local geometry only). */
export function buildGridfinityCellBaseManifold(
  wasm,
  { centerX, centerZ, gridUnitMm, connectionMinY },
) {
  return createRoundedGridfinityFoot(wasm, {
    centerX,
    centerZ,
    gridUnitMm,
    connectionMinY,
  })
}
