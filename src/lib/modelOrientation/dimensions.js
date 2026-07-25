import { getAxisAlignedDimensions } from '../modelOrientation/transformMath.js'

export function formatDimensionMm(value) {
  return (Math.round(value * 100) / 100).toFixed(2)
}

export function computeModelDimensions(geometry, rotation) {
  const { x, y, z } = getAxisAlignedDimensions(geometry, rotation)

  return {
    numeric: { x, y, z },
    formatted: {
      x: formatDimensionMm(x),
      y: formatDimensionMm(y),
      z: formatDimensionMm(z),
    },
  }
}

/** @deprecated Use computeModelDimensions().formatted */
export function computeModelDimensionsMm(geometry, rotation) {
  return computeModelDimensions(geometry, rotation).formatted
}
