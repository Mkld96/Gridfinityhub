import {
  extrudeExteriorFootprintAlongY,
  resolveExteriorFootprintProfile,
} from './binExteriorFootprint.js'
import { GRIDFINITY_UNDERSIDE_PROFILE } from './undersideProfileParams.js'

/**
 * Solid insert block with a flat interior floor at baseHeightMm.
 * Exterior footprint uses the shared rounded-rectangle profile; extends slightly
 * below the floor for a hidden union with underside cells.
 */
export function buildGridfinityInsertBodyManifold(
  wasm,
  {
    widthMm,
    depthMm,
    baseHeightMm,
    wallHeightMm,
    exteriorFootprintProfile,
  },
) {
  const floorY = baseHeightMm
  const overlap = GRIDFINITY_UNDERSIDE_PROFILE.bodyUnionOverlapMm
  const heightMm = wallHeightMm + overlap
  const yBase = floorY - overlap

  return extrudeExteriorFootprintAlongY(wasm, {
    widthMm,
    depthMm,
    heightMm,
    yBase,
    profile: resolveExteriorFootprintProfile(exteriorFootprintProfile),
  })
}
