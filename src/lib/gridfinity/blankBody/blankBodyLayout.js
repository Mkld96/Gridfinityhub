import { GRIDFINITY_UNIT_MM } from '../recommendGridSize.js'
import {
  PREVIEW_BASE_HEIGHT_MM,
  PREVIEW_LIP_HEIGHT_MM,
  PREVIEW_LIP_OVERHANG_MM,
  PREVIEW_WALL_THICKNESS_MM,
} from '../previewBinLayout.js'

export {
  PREVIEW_BASE_HEIGHT_MM,
  PREVIEW_LIP_HEIGHT_MM,
  PREVIEW_LIP_OVERHANG_MM,
  PREVIEW_WALL_THICKNESS_MM,
  GRIDFINITY_UNIT_MM,
}

/** Cell center positions in XZ (Y up), bin centered on origin. */
export function getGridfinityCellCenters(
  gridX,
  gridY,
  gridUnitMm = GRIDFINITY_UNIT_MM,
) {
  const centers = []
  const startX = (-(gridX - 1) * gridUnitMm) / 2
  const startZ = (-(gridY - 1) * gridUnitMm) / 2

  for (let xi = 0; xi < gridX; xi += 1) {
    for (let zi = 0; zi < gridY; zi += 1) {
      centers.push({
        x: startX + xi * gridUnitMm,
        z: startZ + zi * gridUnitMm,
      })
    }
  }

  return centers
}
