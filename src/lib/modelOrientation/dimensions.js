import { getAxisAlignedDimensions } from '../modelOrientation/transformMath.js'
import { sanitizeDimensionMm } from '../gridfinity/gridfinitySettingsState.js'

export function formatDimensionMm(value) {
  const safe = sanitizeDimensionMm(value)
  return (Math.round(safe * 100) / 100).toFixed(2)
}

export function computeModelDimensions(geometry, rotation) {
  const raw = getAxisAlignedDimensions(geometry, rotation)
  const x = sanitizeDimensionMm(raw.x)
  const y = sanitizeDimensionMm(raw.y)
  const z = sanitizeDimensionMm(raw.z)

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
