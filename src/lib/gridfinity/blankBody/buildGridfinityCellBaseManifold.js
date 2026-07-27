import { createSimpleGridfinityCellFoot } from './buildSimpleGridfinityCellFootManifold.js'
import { createRoundedGridfinityFoot } from './createRoundedGridfinityFoot.js'
import { GRIDFINITY_UNDERSIDE_PRODUCTION_FOOT } from './undersideProfileParams.js'

/** Build one foot Manifold at a grid cell center (cell-local geometry only). */
export function buildGridfinityCellBaseManifold(
  wasm,
  { centerX, centerZ, gridUnitMm, connectionMinY },
) {
  const buildFoot =
    GRIDFINITY_UNDERSIDE_PRODUCTION_FOOT === 'simple'
      ? createSimpleGridfinityCellFoot
      : createRoundedGridfinityFoot

  return buildFoot(wasm, {
    centerX,
    centerZ,
    gridUnitMm,
    connectionMinY,
  })
}
