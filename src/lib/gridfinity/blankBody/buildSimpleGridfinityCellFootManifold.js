import {
  getFootProfileForGridUnit,
  resolveFootOuterSizeMm,
} from './undersideProfileParams.js'
import { createAxisAlignedBox, unionManifoldPair } from './manifoldBox.js'

/** Visible underside height for the stable fallback (single slab, no tiers). */
const SIMPLE_VISIBLE_FOOT_HEIGHT_MM = 4.35

/**
 * One cell-local positive foot: plain box + hidden neck into the body floor band.
 * No decorative steps, strips, or chamfers.
 */
export function createSimpleGridfinityCellFoot(
  wasm,
  { centerX, centerZ, gridUnitMm, connectionMinY },
) {
  const profile = getFootProfileForGridUnit(gridUnitMm)
  const outerSize = Math.min(
    resolveFootOuterSizeMm(profile, gridUnitMm),
    gridUnitMm - profile.cellFootGapMm,
  )

  const visibleHeight = SIMPLE_VISIBLE_FOOT_HEIGHT_MM
  const visibleTopY = visibleHeight

  const visibleFoot = createAxisAlignedBox(
    wasm,
    outerSize,
    visibleHeight,
    outerSize,
    0,
    visibleHeight / 2,
    0,
  )

  const neckTopY = connectionMinY + profile.forcedBodyOverlapMm
  const neckHeight = Math.max(0.25, neckTopY - visibleTopY)

  let foot = visibleFoot
  if (neckHeight > 0.01) {
    const neck = createAxisAlignedBox(
      wasm,
      outerSize,
      neckHeight,
      outerSize,
      0,
      visibleTopY + neckHeight / 2,
      0,
    )
    foot = unionManifoldPair(wasm, visibleFoot, neck)
  }

  foot = foot.translate(centerX, 0, centerZ)

  const halfCell = gridUnitMm / 2
  const halfFoot = outerSize / 2
  const cellMinX = centerX - halfCell
  const cellMaxX = centerX + halfCell
  const cellMinZ = centerZ - halfCell
  const cellMaxZ = centerZ + halfCell
  const footMinX = centerX - halfFoot
  const footMaxX = centerX + halfFoot
  const footMinZ = centerZ - halfFoot
  const footMaxZ = centerZ + halfFoot

  const insideCell =
    footMinX >= cellMinX - 0.02 &&
    footMaxX <= cellMaxX + 0.02 &&
    footMinZ >= cellMinZ - 0.02 &&
    footMaxZ <= cellMaxZ + 0.02

  return {
    manifold: foot,
    meta: {
      centerX,
      centerZ,
      outerWidth: outerSize,
      outerDepth: outerSize,
      visibleTopY,
      visibleMaxY: visibleTopY,
      neckTopY,
      gridUnitMm,
      extendsOutsideCell: !insideCell,
      undersideStyle: 'simple',
      cellBounds: { cellMinX, cellMaxX, cellMinZ, cellMaxZ },
      footBounds: { footMinX, footMaxX, footMinZ, footMaxZ },
    },
  }
}
