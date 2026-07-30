import { GRIDFINITY_UNIT_MM } from '../../recommendGridSize.js'

/**
 * Isolated 1×1 foot prototype dimensions (adjust here).
 * Not used by the production simple foot builder.
 */
export const GRIDFINITY_PROTOTYPE_FOOT_PROFILE = {
  gridPitchMm: GRIDFINITY_UNIT_MM,
  cellInsetMm: 2.0,

  /** Largest underside contact patch (view from below). */
  bottomPadWidthMm: 36.5,

  /** Small perimeter step; keep near bottom pad width (no waist). */
  stepWidthMm: 36.6,

  /** Top of the visible outward slope (~38–40 mm, not grid pitch). */
  visibleUpperWidthMm: 38.5,

  /**
   * Hidden connector above visible foot (may approach cell width for body union).
   * Not part of the decorative side silhouette.
   */
  hiddenConnectorWidthMm: 40.0,

  cornerRadiusMm: 3.5,

  /** Arc subdivisions per 90° corner (min 6 enforced in loop builder). */
  segmentsPerCorner: 8,

  bottomPadHeightMm: 1.1,
  /** Short vertical ledge above the pad (Gridfinity step). */
  stepHeightMm: 0.4,
  /** Outward expansion lives in the full-bin flush transition, not the cell foot. */
  slopeHeightMm: 0,

  slopeLoftDivisions: 48,
  regionUnionOverlapMm: 0.06,

  hiddenNeckCornerRadiusMm: 3.0,
  forcedBodyOverlapMm: 0.2,
}

/** Pre-simplification foot profile (diagnostics only). */
export const GRIDFINITY_LEGACY_PROTOTYPE_FOOT_PROFILE = {
  ...GRIDFINITY_PROTOTYPE_FOOT_PROFILE,
  bottomPadHeightMm: 1.25,
  stepHeightMm: 0.65,
  slopeHeightMm: 2.6,
}

const WIDTH_EPSILON_MM = 0.02

/**
 * Reject hourglass / waist: middle width must not be below both neighbors.
 */
export function assertMonotonicVisibleProfileWidths(widthsMm, context = 'visible foot') {
  if (widthsMm.length < 2) {
    return
  }

  for (let i = 1; i < widthsMm.length - 1; i += 1) {
    const prev = widthsMm[i - 1]
    const mid = widthsMm[i]
    const next = widthsMm[i + 1]

    if (mid + WIDTH_EPSILON_MM < prev && mid + WIDTH_EPSILON_MM < next) {
      throw new Error(
        `${context}: waist at index ${i} (${mid.toFixed(2)} mm) is narrower than both neighbors (${prev.toFixed(2)}, ${next.toFixed(2)} mm). Sequence: ${formatWidthSequence(widthsMm)}`,
      )
    }
  }

  for (let i = 1; i < widthsMm.length; i += 1) {
    if (widthsMm[i] + WIDTH_EPSILON_MM < widthsMm[i - 1]) {
      throw new Error(
        `${context}: width decreases upward at index ${i} (${widthsMm[i].toFixed(2)} mm after ${widthsMm[i - 1].toFixed(2)} mm). Sequence: ${formatWidthSequence(widthsMm)}`,
      )
    }
  }
}

export function formatWidthSequence(widthsMm) {
  return widthsMm.map((w) => `${w.toFixed(2)} mm`).join(' → ')
}

export function resolvePrototypeFootWidths(profile, gridUnitMm) {
  const maxInCell = gridUnitMm - profile.cellInsetMm

  let bottomPadWidth = Math.min(profile.bottomPadWidthMm, maxInCell)
  let stepWidth = Math.min(profile.stepWidthMm, maxInCell)
  let visibleUpperWidth = Math.min(profile.visibleUpperWidthMm, maxInCell)

  stepWidth = Math.max(stepWidth, bottomPadWidth)
  visibleUpperWidth = Math.max(visibleUpperWidth, stepWidth)

  const visibleSequence = [bottomPadWidth, stepWidth, visibleUpperWidth]
  assertMonotonicVisibleProfileWidths(visibleSequence)

  let hiddenConnectorWidth = Math.min(
    profile.hiddenConnectorWidthMm,
    gridUnitMm - profile.cellInsetMm * 0.5,
  )
  hiddenConnectorWidth = Math.max(hiddenConnectorWidth, visibleUpperWidth)

  return {
    bottomPadWidth,
    stepWidth,
    visibleUpperWidth,
    hiddenConnectorWidth,
    visibleWidthSequence: visibleSequence,
  }
}

export function getPrototypeFootProfile(gridUnitMm = GRIDFINITY_UNIT_MM) {
  const base = GRIDFINITY_PROTOTYPE_FOOT_PROFILE
  if (gridUnitMm === base.gridPitchMm) {
    return { ...base }
  }

  const scale = gridUnitMm / base.gridPitchMm
  const scaleWidth = (value) => value * scale

  return {
    ...base,
    gridPitchMm: gridUnitMm,
    cellInsetMm: base.cellInsetMm * scale,
    bottomPadWidthMm: scaleWidth(base.bottomPadWidthMm),
    stepWidthMm: scaleWidth(base.stepWidthMm),
    visibleUpperWidthMm: scaleWidth(base.visibleUpperWidthMm),
    hiddenConnectorWidthMm: scaleWidth(base.hiddenConnectorWidthMm),
    cornerRadiusMm: base.cornerRadiusMm * scale,
    bottomPadHeightMm: base.bottomPadHeightMm,
    stepHeightMm: base.stepHeightMm,
    slopeHeightMm: base.slopeHeightMm,
  }
}

export function computePrototypeVisibleHeightMm(
  profile = GRIDFINITY_PROTOTYPE_FOOT_PROFILE,
) {
  const overlap = profile.regionUnionOverlapMm
  const tierHeights = [profile.bottomPadHeightMm]
  if (profile.stepHeightMm > 0.01) {
    tierHeights.push(profile.stepHeightMm)
  }
  if (profile.slopeHeightMm > 0.01) {
    tierHeights.push(profile.slopeHeightMm)
  }

  return (
    tierHeights.reduce((total, height) => total + height, 0) -
    overlap * Math.max(0, tierHeights.length - 1)
  )
}

/** Human-readable side-profile stages for diagnostics (production detailed foot). */
export function describePrototypeFootSideProfileStages(
  profile = GRIDFINITY_PROTOTYPE_FOOT_PROFILE,
) {
  const stages = [
    {
      id: 'bottom-pad',
      kind: 'vertical',
      heightMm: profile.bottomPadHeightMm,
    },
  ]

  if (profile.stepHeightMm > 0.01) {
    stages.push({
      id: 'step',
      kind: 'vertical',
      heightMm: profile.stepHeightMm,
    })
  }

  if (profile.slopeHeightMm > 0.01) {
    stages.push({
      id: 'foot-slope',
      kind: 'slope',
      heightMm: profile.slopeHeightMm,
    })
  }

  return stages
}

export function maxPrototypeFootprintWidthMm(resolvedWidths) {
  return Math.max(
    resolvedWidths.bottomPadWidth,
    resolvedWidths.stepWidth,
    resolvedWidths.visibleUpperWidth,
    resolvedWidths.hiddenConnectorWidth,
  )
}
