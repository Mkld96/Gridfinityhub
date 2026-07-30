import { resolveUndersideStyle } from './undersideProfileParams.js'
import { resolveExteriorFootprintProfile } from './binExteriorFootprint.js'

/**
 * Set to `'simple'` to use the legacy rectangular block (flicker-free baseline).
 * Set to `'gridfinity-v2'` for the rebuilt Gridfinity blank.
 */
export const GRIDFINITY_BLANK_GENERATOR = 'gridfinity-v2'

/**
 * Serializable params for the Gridfinity blank used as the boolean solid.
 * Built from {@link computePreviewBinSpec} output on the main thread.
 */
export function buildGridfinityBlankBodyParams(
  spec,
  { undersideStyle, exteriorFootprintProfile, undersideHeightScale, undersideVerticalDistribution, slopeInsetPerSide } = {},
) {
  return {
    type: 'gridfinity',
    blankGenerator: GRIDFINITY_BLANK_GENERATOR,
    undersideStyle: resolveUndersideStyle(undersideStyle),
    exteriorFootprintProfile: resolveExteriorFootprintProfile(
      exteriorFootprintProfile,
    ),
    undersideHeightScale,
    undersideVerticalDistribution,
    slopeInsetPerSide,
    gridX: spec.gridX,
    gridY: spec.gridY,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
    baseHeightMm: spec.baseHeightMm,
    wallHeightMm: spec.wallHeightMm,
    lipHeightMm: spec.lipHeightMm,
    heightMm: spec.heightMm,
  }
}
