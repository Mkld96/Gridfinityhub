/**
 * Set to `'simple'` to use the legacy rectangular block (flicker-free baseline).
 * Set to `'gridfinity-v2'` for the rebuilt Gridfinity blank.
 */
export const GRIDFINITY_BLANK_GENERATOR = 'gridfinity-v2'

/**
 * Serializable params for the Gridfinity blank used as the boolean solid.
 * Built from {@link computePreviewBinSpec} output on the main thread.
 */
export function buildGridfinityBlankBodyParams(spec) {
  return {
    type: 'gridfinity',
    blankGenerator: GRIDFINITY_BLANK_GENERATOR,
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
