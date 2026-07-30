import { FLUSH_BODY_COLLAR_HEIGHT_MM } from './binExteriorFootprint.js'
import {
  computePrototypeVisibleHeightMm,
  getPrototypeFootProfile,
} from './dev/prototypeFootProfile.js'
import { computeFlushBodyTransitionBounds } from './undersideFlushDiagnostics.js'
import {
  applySlopeInsetToFootProfile,
  computeSlopeReachDiagnostics,
  resolveSlopeInsetPerSide,
} from './undersideSlopeInset.js'
import { GRIDFINITY_UNDERSIDE_PROFILE } from './undersideProfileParams.js'

/** Approved vertical compression for the detailed underside. */
export const DEFAULT_UNDERSIDE_HEIGHT_SCALE = 0.6

/** Dev-only scale presets for comparing compactness. */
export const UNDERSIDE_HEIGHT_SCALE_OPTIONS = [0.5, 0.55, 0.6]

/** Default split of the scaled underside band (must sum to 1). */
export const DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION = {
  id: '45-45-10',
  lowerVerticalRatio: 0.45,
  slopeRatio: 0.45,
  upperConnectionRatio: 0.1,
}

/** Dev-only vertical distribution presets (same total height, different slope steepness). */
export const UNDERSIDE_VERTICAL_DISTRIBUTION_OPTIONS = [
  {
    id: '35-55-10',
    label: '35% vertical / 55% slope / 10% connection',
    lowerVerticalRatio: 0.35,
    slopeRatio: 0.55,
    upperConnectionRatio: 0.1,
  },
  {
    id: '40-50-10',
    label: '40% vertical / 50% slope / 10% connection',
    lowerVerticalRatio: 0.4,
    slopeRatio: 0.5,
    upperConnectionRatio: 0.1,
  },
  {
    id: '45-45-10',
    label: '45% vertical / 45% slope / 10% connection',
    lowerVerticalRatio: 0.45,
    slopeRatio: 0.45,
    upperConnectionRatio: 0.1,
  },
]

const MIN_COLLAR_MM = 0.08
const MIN_OVERLAP_MM = 0.03
const MIN_SLOPE_MM = 0.35

function scaleMm(value, scale, minimum = 0) {
  return Math.max(minimum, value * scale)
}

export function resolveUndersideHeightScale(override, undersideStyle = 'detailed') {
  if (undersideStyle !== 'detailed') {
    return 1
  }

  if (typeof override === 'number' && Number.isFinite(override) && override > 0) {
    return override
  }

  return DEFAULT_UNDERSIDE_HEIGHT_SCALE
}

export function resolveUndersideVerticalDistribution(override, undersideStyle = 'detailed') {
  if (undersideStyle !== 'detailed') {
    return null
  }

  if (typeof override === 'string') {
    const match = UNDERSIDE_VERTICAL_DISTRIBUTION_OPTIONS.find(
      (option) => option.id === override,
    )
    if (match) {
      return match
    }
  }

  if (
    override &&
    typeof override === 'object' &&
    Number.isFinite(override.lowerVerticalRatio) &&
    Number.isFinite(override.slopeRatio) &&
    Number.isFinite(override.upperConnectionRatio)
  ) {
    return override
  }

  return DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION
}

/**
 * Allocate pad + step heights to hit a target lower vertical while preserving
 * the approved pad:step proportion from the base profile.
 */
export function buildDistributedFootProfile(
  baseProfile,
  targetLowerVerticalMm,
  heightScale = 1,
) {
  const overlap = Math.max(
    MIN_OVERLAP_MM,
    baseProfile.regionUnionOverlapMm * heightScale,
  )
  const padHeight = baseProfile.bottomPadHeightMm
  const stepHeight =
    baseProfile.stepHeightMm > 0.01 ? baseProfile.stepHeightMm : 0
  const tierSum = padHeight + stepHeight

  let bottomPadHeightMm = targetLowerVerticalMm + overlap
  let stepHeightMm = 0

  if (stepHeight > 0.01 && tierSum > 0.01) {
    const padShare = padHeight / tierSum
    const grossTierHeight = targetLowerVerticalMm + overlap
    bottomPadHeightMm = grossTierHeight * padShare
    stepHeightMm = grossTierHeight * (1 - padShare)
  }

  return {
    ...baseProfile,
    bottomPadHeightMm,
    stepHeightMm,
    regionUnionOverlapMm: overlap,
    forcedBodyOverlapMm: Math.max(
      MIN_OVERLAP_MM,
      baseProfile.forcedBodyOverlapMm * heightScale,
    ),
  }
}

function computeSlopeReachMetrics({
  footProfile,
  gridUnitMm,
  bodyWidthMm,
  bodyDepthMm,
  slopeInsetPerSide,
  slopeHeightMm,
}) {
  return computeSlopeReachDiagnostics({
    footProfile,
    gridUnitMm,
    bodyWidthMm,
    bodyDepthMm,
    slopeInsetPerSide,
    slopeHeightMm,
  })
}

/**
 * Scale the visible underside band vertically, then redistribute the scaled
 * height across lower vertical, one slope, and a short upper collar.
 */
export function computeUndersideVerticalLayout({
  baseHeightMm,
  wallHeightMm,
  heightScale = 1,
  gridUnitMm,
  widthMm,
  depthMm,
  verticalDistribution,
  slopeInsetPerSide,
  undersideStyle = 'detailed',
}) {
  const { bodyUnionOverlapMm, flushTransitionTopOverlapMm } =
    GRIDFINITY_UNDERSIDE_PROFILE

  const unscaledBodyMinY = baseHeightMm - bodyUnionOverlapMm
  const unscaledTotalUndersideHeightMm = unscaledBodyMinY
  const unscaledFootProfile = getPrototypeFootProfile(gridUnitMm)
  const unscaledLowerVerticalHeightMm =
    computePrototypeVisibleHeightMm(unscaledFootProfile)

  const unscaledTransitionBounds = computeFlushBodyTransitionBounds({
    visibleTopY: unscaledLowerVerticalHeightMm,
    bodyMinY: unscaledBodyMinY,
  })
  const unscaledCollarHeightMm = FLUSH_BODY_COLLAR_HEIGHT_MM
  const unscaledSlopeHeightMm = Math.max(
    0.01,
    unscaledTransitionBounds.heightMm - unscaledCollarHeightMm,
  )

  const resolvedSlopeInset = resolveSlopeInsetPerSide(
    slopeInsetPerSide,
    undersideStyle,
  )

  if (heightScale >= 0.999) {
    const insetFootProfile =
      resolvedSlopeInset != null
        ? applySlopeInsetToFootProfile(
            unscaledFootProfile,
            resolvedSlopeInset,
            gridUnitMm,
          )
        : unscaledFootProfile
    const slopeReach = computeSlopeReachMetrics({
      footProfile: insetFootProfile,
      gridUnitMm,
      bodyWidthMm: widthMm,
      bodyDepthMm: depthMm,
      slopeInsetPerSide: resolvedSlopeInset,
      slopeHeightMm: unscaledSlopeHeightMm,
    })

    return {
      heightScale: 1,
      verticalDistribution: null,
      slopeInsetPerSideMm: resolvedSlopeInset,
      footProfile: insetFootProfile,
      collarHeightMm: unscaledCollarHeightMm,
      flushTransitionTopOverlapMm,
      effectiveBaseHeightMm: baseHeightMm,
      effectiveBodyMinY: unscaledBodyMinY,
      unscaledTotalUndersideHeightMm,
      scaledTotalUndersideHeightMm: unscaledTotalUndersideHeightMm,
      lowerVerticalHeightMm: unscaledLowerVerticalHeightMm,
      slopeHeightMm: unscaledSlopeHeightMm,
      upperConnectionHeightMm: unscaledCollarHeightMm,
      targetLowerVerticalHeightMm: unscaledLowerVerticalHeightMm,
      targetSlopeHeightMm: unscaledSlopeHeightMm,
      targetUpperConnectionHeightMm: unscaledCollarHeightMm,
      bodyHeightMm: wallHeightMm,
      undersidePercentOfBodyHeight:
        wallHeightMm > 0
          ? (unscaledTotalUndersideHeightMm / wallHeightMm) * 100
          : null,
      ...slopeReach,
    }
  }

  const distribution = resolveUndersideVerticalDistribution(
    verticalDistribution,
    undersideStyle,
  )
  const scaledTotalUndersideHeightMm =
    unscaledTotalUndersideHeightMm * heightScale
  const effectiveBodyMinY = scaledTotalUndersideHeightMm
  const effectiveBaseHeightMm = effectiveBodyMinY + bodyUnionOverlapMm

  const targetLowerVerticalHeightMm =
    scaledTotalUndersideHeightMm * distribution.lowerVerticalRatio
  const targetSlopeHeightMm =
    scaledTotalUndersideHeightMm * distribution.slopeRatio
  const targetUpperConnectionHeightMm =
    scaledTotalUndersideHeightMm * distribution.upperConnectionRatio

  let footProfile = buildDistributedFootProfile(
    unscaledFootProfile,
    targetLowerVerticalHeightMm,
    heightScale,
  )

  if (resolvedSlopeInset != null) {
    footProfile = applySlopeInsetToFootProfile(
      footProfile,
      resolvedSlopeInset,
      gridUnitMm,
    )
  }

  const lowerVerticalHeightMm = computePrototypeVisibleHeightMm(footProfile)
  const collarHeightMm = Math.max(MIN_COLLAR_MM, targetUpperConnectionHeightMm)
  const scaledFlushTransitionTopOverlapMm = Math.min(
    bodyUnionOverlapMm,
    scaleMm(flushTransitionTopOverlapMm, heightScale, MIN_OVERLAP_MM),
  )

  const scaledTransitionBounds = computeFlushBodyTransitionBounds({
    visibleTopY: lowerVerticalHeightMm,
    bodyMinY: effectiveBodyMinY,
    flushTransitionTopOverlapMm: scaledFlushTransitionTopOverlapMm,
    footUnionOverlapMm: footProfile.regionUnionOverlapMm,
  })

  const slopeHeightMm = Math.max(
    MIN_SLOPE_MM,
    scaledTransitionBounds.heightMm - collarHeightMm,
  )

  const slopeReach = computeSlopeReachMetrics({
    footProfile,
    gridUnitMm,
    bodyWidthMm: widthMm,
    bodyDepthMm: depthMm,
    slopeInsetPerSide: resolvedSlopeInset,
    slopeHeightMm,
  })

  return {
    heightScale,
    verticalDistribution: distribution,
    slopeInsetPerSideMm: resolvedSlopeInset,
    footProfile,
    collarHeightMm,
    flushTransitionTopOverlapMm: scaledFlushTransitionTopOverlapMm,
    effectiveBaseHeightMm,
    effectiveBodyMinY,
    unscaledTotalUndersideHeightMm,
    scaledTotalUndersideHeightMm,
    lowerVerticalHeightMm,
    slopeHeightMm,
    upperConnectionHeightMm: collarHeightMm,
    targetLowerVerticalHeightMm,
    targetSlopeHeightMm,
    targetUpperConnectionHeightMm,
    bodyHeightMm: wallHeightMm,
    undersidePercentOfBodyHeight:
      wallHeightMm > 0
        ? (scaledTotalUndersideHeightMm / wallHeightMm) * 100
        : null,
    ...slopeReach,
  }
}
