import { GRIDFINITY_UNIT_MM } from '../../recommendGridSize.js'

/** @typedef {'none' | 'slim' | 'default'} PrototypeLipPresetId */

/** Reference total height from the approved old prototype "slim" lip. */
export const OLD_SLIM_TOTAL_HEIGHT_MM = 3.1

/**
 * Shared vertical profile — identical for default and slim.
 * Inner: upper slope at the top edge → lower vertical wall at expanded opening.
 */
export const PROTOTYPE_LIP_VERTICAL_PROFILE = {
  totalHeightMm: OLD_SLIM_TOTAL_HEIGHT_MM,
  topRimHeightMm: 0.85,
  /** Upper band — loft from innerTop (top edge) to innerSlopeEnd (slope base). */
  innerSlopeHeightMm: 0.85,
  /** Lower ~73% — vertical inner wall at expanded opening. */
  lowerInnerVerticalWallHeightMm: 2.25,
  slopeLoftDivisions: 32,
  segmentsPerCorner: 8,
  booleanOverlapMm: 0.08,
}

/** Default horizontal lip — vertical outer, gentle inner slope at the top only. */
export const PROTOTYPE_LIP_HORIZONTAL_DEFAULT = {
  gridPitchMm: GRIDFINITY_UNIT_MM,
  outerSizeMm: 42,
  outerBottomInsetMm: 0.05,
  outerTopOverhangMm: 0.35,
  topRimWidthMm: 2.45,
  innerSlopeReachPerSideMm: 0.8,
  cornerRadiusMm: 3.2,
}

export const PROTOTYPE_LIP_HORIZONTAL_SLIM = {
  gridPitchMm: GRIDFINITY_UNIT_MM,
  outerSizeMm: 42,
  outerBottomInsetMm: 0.05,
  outerTopOverhangMm: 0.35,
  topRimWidthMm: 1.65,
  innerSlopeReachPerSideMm: 0.55,
  cornerRadiusMm: 3.2,
}

const MIN_PRINTABLE_LIP_THICKNESS_MM = 0.55

function resolveOuterSizes(horizontal) {
  const { outerSizeMm, outerBottomInsetMm, outerTopOverhangMm } = horizontal
  return {
    outerBottomSizeMm: outerSizeMm - outerBottomInsetMm,
    outerTopSizeMm: outerSizeMm + outerTopOverhangMm,
  }
}

/**
 * innerTopLoop (smallest) → innerSlopeEndLoop → innerBottomLoop (same as slope end).
 */
export function resolveInnerOpeningSizes(horizontal, outerVerticalSizeMm) {
  const reach = horizontal.innerSlopeReachPerSideMm
  const innerTopSizeMm = outerVerticalSizeMm - 2 * horizontal.topRimWidthMm
  let innerSlopeEndSizeMm = innerTopSizeMm + 2 * reach
  const maxSlopeEnd = outerVerticalSizeMm - 2 * MIN_PRINTABLE_LIP_THICKNESS_MM
  if (innerSlopeEndSizeMm > maxSlopeEnd) {
    innerSlopeEndSizeMm = maxSlopeEnd
  }
  const innerBottomSizeMm = innerSlopeEndSizeMm
  const measuredReach = (innerSlopeEndSizeMm - innerTopSizeMm) / 2
  const innerOpeningSizeMm = (innerTopSizeMm + innerBottomSizeMm) / 2
  const rimWidthMm =
    (horizontal.topRimWidthMm + (outerVerticalSizeMm - innerBottomSizeMm) / 2) / 2

  return {
    innerTopSizeMm,
    innerSlopeEndSizeMm,
    innerBottomSizeMm,
    innerSlopeReachPerSideMm: measuredReach,
    innerOpeningSizeMm,
    rimWidthMm,
  }
}

export function computeInnerProfileHeights(preset) {
  const lowerVerticalInnerWallHeightMm = preset.lowerInnerVerticalWallHeightMm
  const slopeStartHeightMm = lowerVerticalInnerWallHeightMm
  const slopeEndHeightMm = preset.totalHeightMm
  return {
    slopeStartHeightMm,
    slopeEndHeightMm,
    lowerVerticalInnerWallHeightMm,
    slopeStartsAtTop: Math.abs(slopeEndHeightMm - preset.totalHeightMm) < 0.02,
  }
}

function buildPresetFromHorizontal(id, label, horizontal) {
  const { outerTopSizeMm } = resolveOuterSizes(horizontal)
  const inner = resolveInnerOpeningSizes(horizontal, outerTopSizeMm)

  return {
    id,
    label,
    ...PROTOTYPE_LIP_VERTICAL_PROFILE,
    gridPitchMm: horizontal.gridPitchMm,
    outerSizeMm: horizontal.outerSizeMm,
    topRimWidthMm: horizontal.topRimWidthMm,
    innerSlopeReachPerSideMm: inner.innerSlopeReachPerSideMm,
    innerOpeningSizeMm: inner.innerOpeningSizeMm,
    rimWidthMm: inner.rimWidthMm,
    innerTopSizeMm: inner.innerTopSizeMm,
    innerSlopeEndSizeMm: inner.innerSlopeEndSizeMm,
    innerBottomSizeMm: inner.innerBottomSizeMm,
    outerVerticalSizeMm: outerTopSizeMm,
    outerBottomSizeMm: outerTopSizeMm,
    outerTopSizeMm,
    cornerRadiusMm: horizontal.cornerRadiusMm,
  }
}

export const GRIDFINITY_PROTOTYPE_LIP_PRESETS = {
  default: buildPresetFromHorizontal('default', 'Default', PROTOTYPE_LIP_HORIZONTAL_DEFAULT),
  slim: buildPresetFromHorizontal('slim', 'Slim', PROTOTYPE_LIP_HORIZONTAL_SLIM),
}

export const PROTOTYPE_LIP_PRESET_OPTIONS = [
  { id: 'none', label: 'None' },
  { id: 'slim', label: 'Slim' },
  { id: 'default', label: 'Default' },
]

/** @param {PrototypeLipPresetId} presetId */
export function getPrototypeLipPreset(presetId) {
  if (presetId === 'none') {
    return null
  }

  const preset = GRIDFINITY_PROTOTYPE_LIP_PRESETS[presetId]
  if (!preset) {
    throw new Error(`Unknown lip preset: ${presetId}`)
  }

  return { ...preset }
}

export function computeMeasuredInnerSlopeReachPerSideMm(preset) {
  return (preset.innerSlopeEndSizeMm - preset.innerTopSizeMm) / 2
}

export function scaleLipPresetForBin(preset, gridX, gridY) {
  const pitch = preset.gridPitchMm
  const outerSize = gridX * pitch
  const outerDepth = gridY * pitch

  if (Math.abs(outerSize - outerDepth) > 0.01) {
    throw new Error('Lip prototype full-bin preview requires a square grid (gridX === gridY).')
  }

  const delta = (value) => outerSize - (preset.outerSizeMm - value)

  return {
    ...preset,
    outerSizeMm: outerSize,
    innerOpeningSizeMm: delta(preset.innerOpeningSizeMm),
    outerVerticalSizeMm: delta(preset.outerVerticalSizeMm),
    outerBottomSizeMm: delta(preset.outerVerticalSizeMm),
    outerTopSizeMm: delta(preset.outerTopSizeMm),
    innerBottomSizeMm: delta(preset.innerBottomSizeMm),
    innerSlopeEndSizeMm: delta(preset.innerSlopeEndSizeMm),
    innerTopSizeMm: delta(preset.innerTopSizeMm),
    cornerRadiusMm: Math.min(
      preset.cornerRadiusMm * (outerSize / preset.outerSizeMm),
      outerSize / 2 - 0.1,
    ),
  }
}

export function computeAverageRimThicknessMm(preset) {
  const outer = preset.outerVerticalSizeMm ?? preset.outerTopSizeMm
  const bottom = (outer - preset.innerBottomSizeMm) / 2
  const top = (outer - preset.innerTopSizeMm) / 2
  return (bottom + top) / 2
}

export function computeVisibleLipThicknessMm(preset) {
  return computeAverageRimThicknessMm(preset)
}

export function computeOuterOverhangMm(preset) {
  return preset.outerTopSizeMm - preset.outerSizeMm
}

export function computeMinimumMaterialThicknessMm(preset) {
  const outer = preset.outerVerticalSizeMm ?? preset.outerTopSizeMm
  const bottom = (outer - preset.innerBottomSizeMm) / 2
  const top = (outer - preset.innerTopSizeMm) / 2
  return Math.min(bottom, top)
}

export function assertPrototypeLipPreset(preset) {
  const heightSum = preset.lowerInnerVerticalWallHeightMm + preset.topRimHeightMm

  if (Math.abs(heightSum - preset.totalHeightMm) > 0.05) {
    throw new Error(
      `Lip preset "${preset.id}": region heights (${heightSum.toFixed(2)} mm) must sum to totalHeightMm (${preset.totalHeightMm}).`,
    )
  }

  if (Math.abs(preset.innerSlopeHeightMm - preset.topRimHeightMm) > 0.02) {
    throw new Error(
      `Lip preset "${preset.id}": inner slope band must match the upper outer rim band.`,
    )
  }

  const outerVertical = preset.outerVerticalSizeMm ?? preset.outerTopSizeMm
  if (Math.abs(preset.outerBottomSizeMm - outerVertical) > 0.02) {
    throw new Error(
      `Lip preset "${preset.id}": outer face must be vertical (outerBottom equals outer vertical size).`,
    )
  }

  if (Math.abs(preset.innerBottomSizeMm - preset.innerSlopeEndSizeMm) > 0.01) {
    throw new Error(
      `Lip preset "${preset.id}": bottom inner opening must match slope-end opening.`,
    )
  }

  if (preset.innerSlopeEndSizeMm <= preset.innerTopSizeMm + 0.04) {
    throw new Error(
      `Lip preset "${preset.id}": slope-end inner opening must exceed top inner opening.`,
    )
  }

  const measuredReach = computeMeasuredInnerSlopeReachPerSideMm(preset)
  if (measuredReach <= 0.08) {
    throw new Error(
      `Lip preset "${preset.id}": measured inner slope reach (${measuredReach.toFixed(2)} mm) is too small.`,
    )
  }

  const profileHeights = computeInnerProfileHeights(preset)
  if (!profileHeights.slopeStartsAtTop) {
    throw new Error(`Lip preset "${preset.id}": inner slope must start directly under the top rim.`)
  }

  if (profileHeights.slopeEndHeightMm <= profileHeights.slopeStartHeightMm + 0.02) {
    throw new Error(`Lip preset "${preset.id}": inner slope must occupy the upper lip band.`)
  }

  const slopeShare = preset.innerSlopeHeightMm / preset.totalHeightMm
  if (slopeShare < 0.18 || slopeShare > 0.42) {
    throw new Error(
      `Lip preset "${preset.id}": inner slope height should be ~25–40% of total lip height.`,
    )
  }

  const minWall = computeMinimumMaterialThicknessMm(preset)
  if (minWall < MIN_PRINTABLE_LIP_THICKNESS_MM - 0.02) {
    throw new Error(
      `Lip preset "${preset.id}": minimum material thickness (${minWall.toFixed(2)} mm) is below printable minimum.`,
    )
  }
}

export function assertPrototypeLipPresetRelationships() {
  const defaultPreset = GRIDFINITY_PROTOTYPE_LIP_PRESETS.default
  const slimPreset = GRIDFINITY_PROTOTYPE_LIP_PRESETS.slim

  assertPrototypeLipPreset(defaultPreset)
  assertPrototypeLipPreset(slimPreset)

  if (Math.abs(slimPreset.totalHeightMm - defaultPreset.totalHeightMm) > 0.001) {
    throw new Error(
      `slim.totalHeight (${slimPreset.totalHeightMm}) must equal default.totalHeight (${defaultPreset.totalHeightMm}).`,
    )
  }

  const verticalKeys = [
    'lowerInnerVerticalWallHeightMm',
    'innerSlopeHeightMm',
    'topRimHeightMm',
    'slopeLoftDivisions',
  ]
  for (const key of verticalKeys) {
    if (Math.abs(slimPreset[key] - defaultPreset[key]) > 0.001) {
      throw new Error(`Vertical mismatch on "${key}" between slim and default.`)
    }
  }

  const slimVisible = computeVisibleLipThicknessMm(slimPreset)
  const defaultVisible = computeVisibleLipThicknessMm(defaultPreset)
  if (!(slimVisible < defaultVisible)) {
    throw new Error(
      `slim.visibleThickness (${slimVisible.toFixed(3)}) must be less than default (${defaultVisible.toFixed(3)}).`,
    )
  }

  if (slimPreset.outerVerticalSizeMm !== defaultPreset.outerVerticalSizeMm) {
    throw new Error('Slim and default must share the same vertical outer shell.')
  }
}

assertPrototypeLipPresetRelationships()

export function buildLipDiagnosticsInfo(meta, summary, connectedComponentCount, context) {
  const validation = context.validation ?? {}
  return {
    activePreset: meta?.presetId ?? context.activePreset ?? 'none',
    previewMode: context.previewMode,
    gridSize: context.gridSize ?? '1×1',
    binHeightMm: context.binHeightMm ?? null,
    binTotalHeightMm: context.binTotalHeightMm ?? null,
    outerTopWidthMm: meta?.outerTopSizeMm ?? null,
    outerBottomWidthMm: meta?.outerBottomSizeMm ?? null,
    innerTopOpeningWidthMm: meta?.innerTopSizeMm ?? null,
    innerTopOpeningDepthMm: meta?.innerTopSizeMm ?? null,
    innerSlopeEndOpeningWidthMm: meta?.innerSlopeEndSizeMm ?? null,
    innerSlopeEndOpeningDepthMm: meta?.innerSlopeEndSizeMm ?? null,
    innerBottomOpeningWidthMm: meta?.innerBottomSizeMm ?? null,
    innerBottomOpeningDepthMm: meta?.innerBottomSizeMm ?? null,
    innerSlopeReachPerSideMm: meta?.measuredInnerSlopeReachPerSideMm ?? null,
    slopeExpansionPerSideMm: meta?.measuredInnerSlopeReachPerSideMm ?? null,
    totalHeightMm: meta?.totalHeightMm ?? null,
    slopeStartHeightMm: meta?.slopeStartHeightMm ?? null,
    slopeEndHeightMm: meta?.slopeEndHeightMm ?? null,
    innerSlopeHeightMm: meta?.innerSlopeHeightMm ?? null,
    lowerVerticalInnerWallHeightMm: meta?.lowerVerticalInnerWallHeightMm ?? null,
    slopeStartsAtTop: meta?.slopeStartsAtTop ?? null,
    visibleLipThicknessMm: meta?.visibleLipThicknessMm ?? null,
    minimumMaterialThicknessMm: meta?.minimumMaterialThicknessMm ?? null,
    cornerRadiusMm: meta?.cornerRadiusMm ?? null,
    triangleCount: summary?.triangleCount ?? 0,
    connectedComponentCount,
    boundaryEdgeCount: summary?.boundaryEdgeCount ?? 0,
    nonManifoldEdgeCount: summary?.nonManifoldEdgeCount ?? 0,
    validation,
  }
}
