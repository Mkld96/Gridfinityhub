import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { buildGridfinityBlankBodyParams } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'
import { buildBlankDevJobOverrides } from '../gridfinity/blankBody/resolveBlankDevOptions.js'
import { buildBlankBodyCacheKey } from './blankBodyCacheKey.js'

/**
 * Blank-only worker input from grid settings — no cutters, no object placement.
 */
export function buildGridfinityBlankJobInput({
  gridfinitySettings,
  devToolsEnabled = false,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  const spec = computePreviewBinSpec(
    { x: 1, y: gridfinitySettings.previewWallHeightMm ?? 8, z: 1 },
    {
      gridX: gridfinitySettings.gridX,
      gridY: gridfinitySettings.gridY,
    },
    {
      gridX: gridfinitySettings.gridX,
      gridY: gridfinitySettings.gridY,
      previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
      previewClearanceMm: gridfinitySettings.previewClearanceMm,
      previewObjectRecessMm: 0,
    },
  )

  const block = buildGridfinityBlankBodyParams(
    spec,
    buildBlankDevJobOverrides({
      devToolsEnabled,
      devUndersideStyle,
      devExteriorFootprintProfile,
      devUndersideHeightScale,
      devUndersideVerticalDistribution,
      devSlopeInsetPerSide,
    }),
  )

  return {
    block,
    cacheKey: buildBlankBodyCacheKey(block),
  }
}
