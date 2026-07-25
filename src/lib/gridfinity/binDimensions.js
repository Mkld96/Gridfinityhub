import { GRIDFINITY_UNIT_MM } from './recommendGridSize.js'

export function getBinFootprintMm(gridX, gridY) {
  return {
    widthMm: gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridY * GRIDFINITY_UNIT_MM,
  }
}
