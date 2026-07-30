import { createPrototypeRoundedGridfinityFoot } from './dev/createPrototypeRoundedGridfinityFoot.js'
import {
  getPrototypeFootProfile,
  maxPrototypeFootprintWidthMm,
  resolvePrototypeFootWidths,
} from './dev/prototypeFootProfile.js'

/**
 * One cell-local detailed Gridfinity foot (approved prototype profile + hidden neck).
 * Reuses createPrototypeRoundedGridfinityFoot without copying or altering dimensions.
 */
export function createRoundedGridfinityFoot(
  wasm,
  { centerX, centerZ, gridUnitMm, connectionMinY, footProfile },
) {
  const build = createPrototypeRoundedGridfinityFoot(wasm, {
    centerX,
    centerZ,
    gridUnitMm,
    connectionMinY,
    includeNeck: false,
    profile: footProfile,
  })

  const profile = footProfile ?? getPrototypeFootProfile(gridUnitMm)
  const widths = resolvePrototypeFootWidths(profile, gridUnitMm)
  const footprint = maxPrototypeFootprintWidthMm(widths)
  const halfCell = gridUnitMm / 2
  const halfFoot = footprint / 2

  return {
    manifold: build.manifold,
    meta: {
      centerX: build.meta.centerX,
      centerZ: build.meta.centerZ,
      outerWidth: footprint,
      outerDepth: footprint,
      visibleTopY: build.meta.visibleTopY,
      visibleMaxY: build.meta.visibleTopY,
      neckTopY: build.meta.neckTopY,
      visibleUpperWidthMm: build.meta.visibleUpperWidthMm,
      gridUnitMm: build.meta.gridUnitMm,
      extendsOutsideCell: build.meta.extendsOutsideCell,
      undersideStyle: 'detailed',
      cellBounds: {
        cellMinX: centerX - halfCell,
        cellMaxX: centerX + halfCell,
        cellMinZ: centerZ - halfCell,
        cellMaxZ: centerZ + halfCell,
      },
      footBounds: {
        footMinX: centerX - halfFoot,
        footMaxX: centerX + halfFoot,
        footMinZ: centerZ - halfFoot,
        footMaxZ: centerZ + halfFoot,
      },
      prototypeMeta: build.meta,
    },
  }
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
      undersideStyle: meta.undersideStyle ?? null,
    })),
    allFeetInsideCells: footMetas.every((meta) => !meta.extendsOutsideCell),
    footCountMatchesGrid: footMetas.length === gridX * gridY,
  }
}
