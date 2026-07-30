import { createSimpleGridfinityCellFoot } from './buildSimpleGridfinityCellFootManifold.js'
import { createRoundedGridfinityFoot } from './createRoundedGridfinityFoot.js'
import { resolveUndersideStyle } from './undersideProfileParams.js'

/** Build one foot Manifold at a grid cell center (cell-local geometry only). */
export function buildGridfinityCellBaseManifold(
  wasm,
  { centerX, centerZ, gridUnitMm, connectionMinY, undersideStyle, footProfile },
) {
  const style = resolveUndersideStyle(undersideStyle)

  if (style === 'simple') {
    return createSimpleGridfinityCellFoot(wasm, {
      centerX,
      centerZ,
      gridUnitMm,
      connectionMinY,
    })
  }

  return createRoundedGridfinityFoot(wasm, {
    centerX,
    centerZ,
    gridUnitMm,
    connectionMinY,
    footProfile,
  })
}
