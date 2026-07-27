import {
  getFootProfileForGridUnit,
  resolveFootOuterSizeMm,
} from './undersideProfileParams.js'
import {
  createAxisAlignedBox,
  subtractManifold,
  unionManifoldParts,
} from './manifoldBox.js'

/**
 * One cell-local rounded-square Gridfinity foot (visible steps + hidden neck).
 */
export function createRoundedGridfinityFoot(
  wasm,
  {
    centerX,
    centerZ,
    gridUnitMm,
    connectionMinY,
    outerSize: outerSizeOverride,
    profileLevels: profileLevelsOverride,
  },
) {
  const profile = getFootProfileForGridUnit(gridUnitMm)
  const outerSize = Math.min(
    outerSizeOverride ?? resolveFootOuterSizeMm(profile, gridUnitMm),
    gridUnitMm - profile.cellFootGapMm,
  )
  const profileLevels = profileLevelsOverride ?? profile.profileLevels

  const overlap = profile.tierVerticalOverlapMm
  const solids = []
  let cursorY = 0

  for (const level of profileLevels) {
    const size = Math.min(level.width, outerSize)
    const centerY = cursorY + level.height / 2
    solids.push(
      softenRoundedSquareSlab(wasm, {
        size,
        height: level.height,
        centerX: 0,
        centerY,
        centerZ: 0,
        cornerChamferSize: level.cornerRadius,
      }),
    )
    cursorY += level.height - overlap
  }

  const visibleTopY = cursorY + overlap
  const neckTopY = connectionMinY + profile.forcedBodyOverlapMm
  const neckHeight = Math.max(0.25, neckTopY - visibleTopY)

  if (neckHeight > 0.01) {
    solids.push(
      softenRoundedSquareSlab(wasm, {
        size: outerSize,
        height: neckHeight,
        centerX: 0,
        centerY: visibleTopY + neckHeight / 2,
        centerZ: 0,
        cornerChamferSize: profile.hiddenNeckCornerRadius,
      }),
    )
  }

  let foot = unionManifoldParts(wasm, solids)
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
      cellBounds: { cellMinX, cellMaxX, cellMinZ, cellMaxZ },
      footBounds: { footMinX, footMaxX, footMinZ, footMaxZ },
    },
  }
}

function softenRoundedSquareSlab(
  wasm,
  { size, height, centerX, centerY, centerZ, cornerChamferSize },
) {
  let slab = createAxisAlignedBox(
    wasm,
    size,
    height,
    size,
    centerX,
    centerY,
    centerZ,
  )

  const chamferH = Math.min(height, cornerChamferSize * 0.85)
  if (cornerChamferSize <= 0 || chamferH <= 0.05) {
    return slab
  }

  return chamferSlabCorners(wasm, slab, {
    half: size / 2,
    centerX,
    centerY,
    centerZ,
    chamferSize: cornerChamferSize,
    chamferH,
  })
}

function chamferSlabCorners(
  wasm,
  slab,
  { half, centerX, centerY, centerZ, chamferSize, chamferH },
) {
  const inset = half - chamferSize / 2
  const corners = [
    [centerX + inset, centerZ + inset],
    [centerX + inset, centerZ - inset],
    [centerX - inset, centerZ + inset],
    [centerX - inset, centerZ - inset],
  ]

  let result = slab
  for (const [x, z] of corners) {
    const cutter = createAxisAlignedBox(
      wasm,
      chamferSize,
      chamferH + 0.02,
      chamferSize,
      x,
      centerY,
      z,
    )
    result = subtractManifold(result, cutter)
  }

  return result
}

export function buildFootPlacementDiagnostics(gridX, gridY, footMetas) {
  return {
    gridX,
    gridY,
    generatedFootCount: footMetas.length,
    expectedFootCount: gridX * gridY,
    feet: footMetas.map((meta) => ({
      centerX: meta.centerX,
      centerZ: meta.centerZ,
      outerWidth: meta.outerWidth,
      outerDepth: meta.outerDepth,
      visibleMaxY: meta.visibleMaxY,
      extendsOutsideCell: meta.extendsOutsideCell,
    })),
    allFeetInsideCells: footMetas.every((meta) => !meta.extendsOutsideCell),
    footCountMatchesGrid: footMetas.length === gridX * gridY,
  }
}
