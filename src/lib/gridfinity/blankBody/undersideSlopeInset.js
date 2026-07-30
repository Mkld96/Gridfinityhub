import { resolvePrototypeFootWidths } from './dev/prototypeFootProfile.js'

/** Approved horizontal inset from body wall to lower vertical foot (each side). */
export const DEFAULT_SLOPE_INSET_PER_SIDE_MM = 2.0

/** Dev-only slope reach presets (upper connection width unchanged). */
export const SLOPE_INSET_PER_SIDE_OPTIONS = [1.5, 2.0, 2.5, 3.0]

export function resolveSlopeInsetPerSide(override, undersideStyle = 'detailed') {
  if (undersideStyle !== 'detailed') {
    return null
  }

  if (typeof override === 'number' && Number.isFinite(override) && override >= 0) {
    return override
  }

  return DEFAULT_SLOPE_INSET_PER_SIDE_MM
}

/**
 * Widen the lower vertical foot so the single flush slope spans slopeInsetPerSide
 * on each side relative to the cell/body upper connection (gridUnitMm wide).
 * Widths are uniform through the lower vertical — no horizontal shoulder.
 */
export function applySlopeInsetToFootProfile(
  profile,
  slopeInsetPerSide,
  gridUnitMm,
) {
  if (slopeInsetPerSide == null || slopeInsetPerSide < 0) {
    return { ...profile }
  }

  const maxInCell = gridUnitMm - profile.cellInsetMm
  const targetWidth = Math.min(
    maxInCell,
    Math.max(0, gridUnitMm - 2 * slopeInsetPerSide),
  )

  if (targetWidth < 0.01) {
    throw new Error(
      `slopeInsetPerSide=${slopeInsetPerSide} leaves no room inside a ${gridUnitMm} mm cell (max ${maxInCell.toFixed(2)} mm).`,
    )
  }

  return {
    ...profile,
    bottomPadWidthMm: targetWidth,
    stepWidthMm: targetWidth,
    visibleUpperWidthMm: targetWidth,
    hiddenConnectorWidthMm: Math.max(profile.hiddenConnectorWidthMm, targetWidth),
  }
}

export function computeSlopeReachDiagnostics({
  footProfile,
  gridUnitMm,
  bodyWidthMm,
  bodyDepthMm,
  slopeInsetPerSide,
  slopeHeightMm,
}) {
  const widths = resolvePrototypeFootWidths(footProfile, gridUnitMm)
  const lowerVerticalWidthMm = widths.visibleUpperWidth
  const lowerVerticalDepthMm = widths.visibleUpperWidth
  const upperConnectionWidthMm = bodyWidthMm ?? gridUnitMm
  const upperConnectionDepthMm = bodyDepthMm ?? gridUnitMm
  const horizontalSlopeReachMm = Math.max(
    0,
    (upperConnectionWidthMm - lowerVerticalWidthMm) / 2,
  )
  const slopeAngleDeg =
    slopeHeightMm > 0.01
      ? (Math.atan(horizontalSlopeReachMm / slopeHeightMm) * 180) / Math.PI
      : null

  return {
    slopeInsetPerSideMm: slopeInsetPerSide,
    lowerVerticalWidthMm,
    lowerVerticalDepthMm,
    upperConnectionWidthMm,
    upperConnectionDepthMm,
    slopeReachLowerWidthMm: lowerVerticalWidthMm,
    slopeReachUpperWidthMm: upperConnectionWidthMm,
    horizontalSlopeReachMm,
    slopeAngleDeg,
  }
}
