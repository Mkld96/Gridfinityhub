import {
  PREVIEW_LIP_OVERHANG_MM,
  PREVIEW_WALL_THICKNESS_MM,
} from './blankBodyLayout.js'
import { createAxisAlignedBox } from './manifoldBox.js'

/** Four lip wall solids for the full bin (returned separately for the final union). */
export function collectGridfinityTopLipManifolds(
  wasm,
  {
    widthMm,
    depthMm,
    baseHeightMm,
    wallHeightMm,
    lipHeightMm,
    wallThickness = PREVIEW_WALL_THICKNESS_MM,
    lipOverhang = PREVIEW_LIP_OVERHANG_MM,
  },
) {
  const rimCenterY = baseHeightMm + wallHeightMm + lipHeightMm / 2
  const outerW = widthMm + lipOverhang
  const outerD = depthMm + lipOverhang
  const outerHalfW = outerW / 2
  const outerHalfD = outerD / 2

  return [
    createAxisAlignedBox(
      wasm,
      outerW,
      lipHeightMm,
      wallThickness,
      0,
      rimCenterY,
      outerHalfD - wallThickness / 2,
    ),
    createAxisAlignedBox(
      wasm,
      outerW,
      lipHeightMm,
      wallThickness,
      0,
      rimCenterY,
      -outerHalfD + wallThickness / 2,
    ),
    createAxisAlignedBox(
      wasm,
      wallThickness,
      lipHeightMm,
      outerD,
      -outerHalfW + wallThickness / 2,
      rimCenterY,
      0,
    ),
    createAxisAlignedBox(
      wasm,
      wallThickness,
      lipHeightMm,
      outerD,
      outerHalfW - wallThickness / 2,
      rimCenterY,
      0,
    ),
  ]
}
