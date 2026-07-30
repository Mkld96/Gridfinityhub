import { GRIDFINITY_UNDERSIDE_PROFILE } from './undersideProfileParams.js'
import {
  extrudeExteriorFootprintAlongY,
  resolveExteriorFootprintProfile,
} from './binExteriorFootprint.js'
import { createAxisAlignedBox } from './manifoldBox.js'

const FLOOR_EPSILON_MM = 0.001

/**
 * Hidden connector entirely inside the main-body floor band (not in visible foot channels).
 */
export function computeHiddenConnectorSlabBounds({
  floorY,
  bodyMinY,
  minThicknessMm = GRIDFINITY_UNDERSIDE_PROFILE.connectorSlabMinThicknessMm,
}) {
  const maxY = floorY - FLOOR_EPSILON_MM
  let minY = bodyMinY
  let thicknessMm = maxY - minY

  if (thicknessMm < minThicknessMm) {
    minY = maxY - minThicknessMm
    thicknessMm = minThicknessMm
  }

  return {
    minY,
    maxY,
    thicknessMm,
    centerY: (minY + maxY) / 2,
  }
}

export function buildUndersideConnectorSlabManifold(
  wasm,
  {
    widthMm,
    depthMm,
    slabBounds,
    centerX = 0,
    centerZ = 0,
    roundedFootprint = false,
    exteriorFootprintProfile,
    segmentsPerQuadrant,
  },
) {
  if (roundedFootprint) {
    return extrudeExteriorFootprintAlongY(wasm, {
      widthMm,
      depthMm,
      profile: resolveExteriorFootprintProfile(exteriorFootprintProfile),
      segmentsPerQuadrant,
      heightMm: slabBounds.thicknessMm,
      yBase: slabBounds.minY,
      centerX,
      centerZ,
    })
  }

  return createAxisAlignedBox(
    wasm,
    widthMm,
    slabBounds.thicknessMm,
    depthMm,
    centerX,
    slabBounds.centerY,
    centerZ,
  )
}

export function connectorSlabBelowInteriorFloor(
  slabBounds,
  floorY,
  epsilon = FLOOR_EPSILON_MM,
) {
  return slabBounds.maxY <= floorY + epsilon
}
