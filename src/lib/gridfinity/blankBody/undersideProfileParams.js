import { GRIDFINITY_UNIT_MM } from '../recommendGridSize.js'

/**
 * Production underside foot builder.
 * - `'simple'`: one plain positive foot per cell (stable boolean baseline).
 * - `'rounded-profile'`: tiered rounded-square foot (experimental; not wired to production).
 */
export const GRIDFINITY_UNDERSIDE_PRODUCTION_FOOT = 'simple'

/**
 * Parametric rounded-square Gridfinity foot (one 42 mm cell). No full-bin geometry.
 */
export const GRIDFINITY_UNDERSIDE_PROFILE = {
  gridPitchMm: GRIDFINITY_UNIT_MM,
  cellFootGapMm: 2.4,
  footOuterSizeMm: 39.6,

  /**
   * Bottom → top cross-section (one 42 mm cell). Optional slopeFromWidth builds a chamfered ramp to width.
   */
  profileLevels: [
    { width: 39.6, height: 2.6, cornerRadius: 2.6 },
    { width: 32.5, height: 1.05, cornerRadius: 2.4 },
    { width: 39.6, height: 1.35, cornerRadius: 2.6, slopeFromWidth: 32.5 },
    { width: 39.6, height: 1.15, cornerRadius: 2.6 },
  ],

  /** Bottom pad corner treatment (matches first profile level). */
  bottomPadCornerRadiusMm: 2.6,

  /** Number of stacked slabs used to approximate the sloped transition level. */
  transitionSlopeSteps: 5,

  tierVerticalOverlapMm: 0.1,

  /** Cell-local neck into the hidden connector band (same width as foot outer). */
  hiddenNeckCornerRadius: 2.5,

  connectorSlabMinThicknessMm: 0.35,
  connectorMinOverlapMm: 0.3,
  bodyUnionOverlapMm: 0.5,
  forcedBodyOverlapMm: 0.2,
}

export function getFootProfileForGridUnit(gridUnitMm = GRIDFINITY_UNIT_MM) {
  if (gridUnitMm === GRIDFINITY_UNDERSIDE_PROFILE.gridPitchMm) {
    return GRIDFINITY_UNDERSIDE_PROFILE
  }

  const scale = gridUnitMm / GRIDFINITY_UNDERSIDE_PROFILE.gridPitchMm
  const footOuter = Math.min(
    gridUnitMm - GRIDFINITY_UNDERSIDE_PROFILE.cellFootGapMm * scale,
    GRIDFINITY_UNDERSIDE_PROFILE.footOuterSizeMm * scale,
  )

  return {
    ...GRIDFINITY_UNDERSIDE_PROFILE,
    gridPitchMm: gridUnitMm,
    cellFootGapMm: GRIDFINITY_UNDERSIDE_PROFILE.cellFootGapMm * scale,
    footOuterSizeMm: footOuter,
    profileLevels: GRIDFINITY_UNDERSIDE_PROFILE.profileLevels.map((level) => ({
      width: Math.min(footOuter, level.width * scale),
      height: level.height,
      cornerRadius: level.cornerRadius * scale,
      ...(level.slopeFromWidth != null
        ? {
            slopeFromWidth: Math.min(
              footOuter,
              level.slopeFromWidth * scale,
            ),
          }
        : {}),
    })),
    hiddenNeckCornerRadius:
      GRIDFINITY_UNDERSIDE_PROFILE.hiddenNeckCornerRadius * scale,
  }
}

export function resolveFootOuterSizeMm(profile, gridUnitMm) {
  return Math.min(profile.footOuterSizeMm, gridUnitMm - profile.cellFootGapMm)
}

export function computeVisibleFootHeightMm(
  profile = GRIDFINITY_UNDERSIDE_PROFILE,
) {
  const overlap = profile.tierVerticalOverlapMm
  const levels = profile.profileLevels.length
  const sum = profile.profileLevels.reduce(
    (total, level) => total + level.height,
    0,
  )
  return sum - overlap * Math.max(0, levels - 1)
}
