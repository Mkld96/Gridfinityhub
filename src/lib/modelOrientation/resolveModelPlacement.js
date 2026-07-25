import { computePlacementPosition } from '../modelOrientation/transformMath.js'
import { computeCenteredPlacementInBin } from '../gridfinity/centerInBin.js'

export function resolveModelPlacement(geometry, rotation, binPreview) {
  if (binPreview?.visible) {
    return computeCenteredPlacementInBin(
      geometry,
      rotation,
      binPreview.widthMm,
      binPreview.depthMm,
      {
        baseHeightMm: binPreview.baseHeightMm,
        wallHeightMm: binPreview.wallHeightMm,
        objectRecessMm: binPreview.objectRecessMm,
      },
    )
  }

  return computePlacementPosition(geometry, rotation)
}
