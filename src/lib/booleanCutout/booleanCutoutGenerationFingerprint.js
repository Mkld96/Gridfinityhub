import { GRIDFINITY_BLANK_GENERATOR } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'

/**
 * Stable key for inputs that affect boolean cutout generation (not camera/selection).
 */
export function buildBooleanCutoutGenerationFingerprint({
  modelId,
  viewRevision,
  positionOffset,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  return JSON.stringify({
    blankGenerator: GRIDFINITY_BLANK_GENERATOR,
    undersideStyle: devUndersideStyle ?? null,
    exteriorFootprintProfile: devExteriorFootprintProfile ?? null,
    undersideHeightScale: devUndersideHeightScale ?? null,
    undersideVerticalDistribution: devUndersideVerticalDistribution ?? null,
    slopeInsetPerSide: devSlopeInsetPerSide ?? null,
    modelId,
    viewRevision: viewRevision ?? 0,
    offsetX: positionOffset?.x ?? 0,
    offsetZ: positionOffset?.z ?? 0,
    gridX: gridfinitySettings?.gridX,
    gridY: gridfinitySettings?.gridY,
    previewClearanceMm: gridfinitySettings?.previewClearanceMm,
    previewWallHeightMm: gridfinitySettings?.previewWallHeightMm,
    previewObjectRecessMm: gridfinitySettings?.previewObjectRecessMm,
  })
}

export function isBooleanCutoutResultStale(storedFingerprint, currentFingerprint) {
  if (!storedFingerprint || !currentFingerprint) {
    return true
  }
  return storedFingerprint !== currentFingerprint
}
