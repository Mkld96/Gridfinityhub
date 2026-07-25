import { computePlacementPosition } from '../modelOrientation/transformMath.js'
import {
  computeCenteredPlacementInBin,
  getBinFootprintMm,
} from '../gridfinity/centerInBin.js'
import { GRIDFINITY_UNIT_MM } from '../gridfinity/recommendGridSize.js'

export function resolveModelPlacement(geometry, rotation, binPreview) {
  if (binPreview?.visible) {
    const { widthMm, depthMm } = getBinFootprintMm(
      binPreview.gridX,
      binPreview.gridY,
      GRIDFINITY_UNIT_MM,
    )
    return computeCenteredPlacementInBin(geometry, rotation, widthMm, depthMm)
  }

  return computePlacementPosition(geometry, rotation)
}
