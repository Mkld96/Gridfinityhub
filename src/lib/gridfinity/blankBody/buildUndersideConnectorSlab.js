import { GRIDFINITY_UNDERSIDE_PROFILE } from './undersideProfileParams.js'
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
  { widthMm, depthMm, slabBounds },
) {
  return createAxisAlignedBox(
    wasm,
    widthMm,
    slabBounds.thicknessMm,
    depthMm,
    0,
    slabBounds.centerY,
    0,
  )
}

export function connectorSlabBelowInteriorFloor(
  slabBounds,
  floorY,
  epsilon = FLOOR_EPSILON_MM,
) {
  return slabBounds.maxY <= floorY + epsilon
}
