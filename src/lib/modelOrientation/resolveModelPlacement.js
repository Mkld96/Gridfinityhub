import { computePlacementPosition } from '../modelOrientation/transformMath.js'
import { computeCenteredPlacementInBin } from '../gridfinity/centerInBin.js'

export function resolveModelPlacement(geometry, rotation, binPlacement) {
  if (binPlacement) {
    return computeCenteredPlacementInBin(
      geometry,
      rotation,
      binPlacement.widthMm,
      binPlacement.depthMm,
      {
        baseHeightMm: binPlacement.baseHeightMm,
        wallHeightMm: binPlacement.wallHeightMm,
        objectRecessMm: binPlacement.objectRecessMm,
      },
    )
  }

  return computePlacementPosition(geometry, rotation)
}
