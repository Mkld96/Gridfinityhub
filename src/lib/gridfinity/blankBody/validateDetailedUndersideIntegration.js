import Module from 'manifold-3d'
import { GRIDFINITY_UNIT_MM } from '../recommendGridSize.js'
import {
  PREVIEW_BASE_HEIGHT_MM,
  PREVIEW_LIP_HEIGHT_MM,
} from '../previewBinLayout.js'
import { buildGridfinityBlankBodyWithDiagnostics } from './buildGridfinityBlankBodyManifold.js'
import { DEFAULT_EXTERIOR_FOOTPRINT_PROFILE } from './binExteriorFootprint.js'
import {
  DEFAULT_UNDERSIDE_HEIGHT_SCALE,
  DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION,
  UNDERSIDE_VERTICAL_DISTRIBUTION_OPTIONS,
} from './undersideHeightScale.js'
import {
  DEFAULT_SLOPE_INSET_PER_SIDE_MM,
  SLOPE_INSET_PER_SIDE_OPTIONS,
} from './undersideSlopeInset.js'

const VALIDATION_LAYOUTS = [
  { gridX: 1, gridY: 1, label: '1×1' },
  { gridX: 2, gridY: 2, label: '2×2' },
  { gridX: 3, gridY: 2, label: '3×2' },
]

function buildValidationParams({ gridX, gridY }) {
  const wallHeightMm = 20

  return {
    gridX,
    gridY,
    widthMm: gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridY * GRIDFINITY_UNIT_MM,
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm,
    lipHeightMm: PREVIEW_LIP_HEIGHT_MM,
    heightMm: PREVIEW_BASE_HEIGHT_MM + wallHeightMm + PREVIEW_LIP_HEIGHT_MM,
    undersideStyle: 'detailed',
    exteriorFootprintProfile: DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  }
}

async function validateSlopeInsetOption(wasm, slopeInsetPerSide) {
  const results = []

  for (const layout of VALIDATION_LAYOUTS) {
    let blank = null

    try {
      const params = {
        ...buildValidationParams(layout),
        undersideHeightScale: DEFAULT_UNDERSIDE_HEIGHT_SCALE,
        undersideVerticalDistribution: DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION.id,
        slopeInsetPerSide,
      }
      const build = buildGridfinityBlankBodyWithDiagnostics(wasm, params)
      blank = build.manifold
      const { diagnostics } = build
      const vl = diagnostics.undersideVerticalLayout

      const report = {
        slopeInsetPerSide,
        layout: layout.label,
        totalUndersideHeightMm: vl?.scaledTotalUndersideHeightMm ?? null,
        upperConnectionWidthMm: vl?.upperConnectionWidthMm ?? null,
        upperConnectionDepthMm: vl?.upperConnectionDepthMm ?? null,
        lowerVerticalWidthMm: vl?.lowerVerticalWidthMm ?? null,
        lowerVerticalDepthMm: vl?.lowerVerticalDepthMm ?? null,
        lowerVerticalHeightMm: vl?.lowerVerticalHeightMm ?? null,
        slopeHeightMm: vl?.slopeHeightMm ?? null,
        horizontalSlopeReachMm: vl?.horizontalSlopeReachMm ?? null,
        slopeAngleDeg: vl?.slopeAngleDeg ?? null,
        flushOk: diagnostics.undersideFlush?.flushOk ?? null,
        finalComponentCount: diagnostics.connectedComponentCount,
        boundaryEdgeCount: diagnostics.finalBoundaryEdges,
        nonManifoldEdgeCount: diagnostics.finalNonManifoldEdges,
        ok:
          diagnostics.connectedComponentCount === 1 &&
          diagnostics.finalBoundaryEdges === 0 &&
          diagnostics.finalNonManifoldEdges === 0 &&
          diagnostics.finalDuplicateTriangles === 0 &&
          (diagnostics.undersideFlush?.flushOk ?? true),
      }

      results.push(report)
      console.info('[Gridfinity slope inset validation]', report)
    } finally {
      blank?.delete?.()
    }
  }

  return results
}

async function validateDistributionOption(wasm, distributionId) {
  const results = []

  for (const layout of VALIDATION_LAYOUTS) {
    let blank = null

    try {
      const params = {
        ...buildValidationParams(layout),
        undersideHeightScale: DEFAULT_UNDERSIDE_HEIGHT_SCALE,
        undersideVerticalDistribution: distributionId,
      }
      const build = buildGridfinityBlankBodyWithDiagnostics(wasm, params)
      blank = build.manifold
      const { diagnostics } = build
      const vl = diagnostics.undersideVerticalLayout

      const report = {
        distribution: distributionId,
        layout: layout.label,
        totalUndersideHeightMm: vl?.scaledTotalUndersideHeightMm ?? null,
        lowerVerticalHeightMm: vl?.lowerVerticalHeightMm ?? null,
        slopeHeightMm: vl?.slopeHeightMm ?? null,
        upperConnectionHeightMm: vl?.upperConnectionHeightMm ?? null,
        horizontalSlopeReachMm: vl?.horizontalSlopeReachMm ?? null,
        slopeAngleDeg: vl?.slopeAngleDeg ?? null,
        flushOk: diagnostics.undersideFlush?.flushOk ?? null,
        finalComponentCount: diagnostics.connectedComponentCount,
        boundaryEdgeCount: diagnostics.finalBoundaryEdges,
        nonManifoldEdgeCount: diagnostics.finalNonManifoldEdges,
        ok:
          diagnostics.connectedComponentCount === 1 &&
          diagnostics.finalBoundaryEdges === 0 &&
          diagnostics.finalNonManifoldEdges === 0 &&
          diagnostics.finalDuplicateTriangles === 0 &&
          (diagnostics.undersideFlush?.flushOk ?? true),
      }

      results.push(report)
      console.info('[Gridfinity underside distribution validation]', report)
    } finally {
      blank?.delete?.()
    }
  }

  return results
}

/**
 * Validate detailed underside integration for approved multi-cell layouts.
 * Deletes each returned Manifold before continuing.
 */
export async function validateDetailedUndersideLayouts(wasm) {
  const results = []

  for (const layout of VALIDATION_LAYOUTS) {
    let blank = null

    try {
      const params = {
        ...buildValidationParams(layout),
        undersideHeightScale: DEFAULT_UNDERSIDE_HEIGHT_SCALE,
        undersideVerticalDistribution: DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION.id,
        slopeInsetPerSide: DEFAULT_SLOPE_INSET_PER_SIDE_MM,
      }
      const build = buildGridfinityBlankBodyWithDiagnostics(wasm, params)
      blank = build.manifold
      const { diagnostics } = build

      const report = {
        layout: layout.label,
        gridX: layout.gridX,
        gridY: layout.gridY,
        approvedFootCount: diagnostics.footPlacement?.generatedFootCount,
        feetGroupComponentCount: diagnostics.undersideBaseComponentCountBeforeConnector,
        feetToFlushIntersectionVolumeMm3:
          diagnostics.feetToFlushIntersectionVolumeMm3,
        feetToConnectorIntersectionVolumeMm3:
          diagnostics.baseConnectorIntersectionVolumeMm3,
        connectorToBodyIntersectionVolumeMm3:
          diagnostics.bodyConnectorIntersectionVolumeMm3,
    flushOk: diagnostics.undersideFlush?.flushOk ?? null,
        perSideInsets: diagnostics.undersideFlush?.perSideInsets ?? null,
        joinSlicePerSideInsets:
          diagnostics.undersideFlush?.joinSlicePerSideInsets ?? null,
        bodyOuterWidthMm: diagnostics.undersideFlush?.bodyOuterWidthMm ?? null,
        bodyOuterDepthMm: diagnostics.undersideFlush?.bodyOuterDepthMm ?? null,
        bodyOuterCornerRadiusMm:
          diagnostics.undersideFlush?.bodyOuterCornerRadiusMm ?? null,
        upperConnectionCornerRadiusMm:
          diagnostics.undersideFlush?.upperConnectionCornerRadiusMm ?? null,
        cornerRadii: diagnostics.undersideFlush?.cornerRadii ?? null,
        exteriorFootprintProfile:
          diagnostics.undersideFlush?.cornerRadii?.exteriorFootprintProfile ?? null,
        squircleExponent:
          diagnostics.undersideFlush?.cornerRadii?.squircleExponent ?? null,
        nominalCornerWallThicknessMm:
          diagnostics.undersideFlush?.cornerRadii?.nominalCornerWallThicknessMm ??
          null,
    upperConnectionWasRectangular:
      diagnostics.undersideFlush?.cornerRadii?.upperConnectionWasRectangular ??
      null,
        oldInsetPerSideXmm: diagnostics.undersideFlush?.perSideInsets?.leftInset ?? null,
        flushTransitionWidthMm:
          diagnostics.undersideFlush?.flushTransitionWidthMm ?? null,
        finalComponentCount: diagnostics.connectedComponentCount,
        boundaryEdgeCount: diagnostics.finalBoundaryEdges,
        nonManifoldEdgeCount: diagnostics.finalNonManifoldEdges,
        duplicateTriangleCount: diagnostics.finalDuplicateTriangles,
        triangleCount: diagnostics.trianglesAfterFinalUnion,
        undersideHeightScale: diagnostics.undersideHeightScale ?? null,
        undersideVerticalDistribution:
          diagnostics.undersideVerticalDistribution ?? null,
        slopeInsetPerSideMm: diagnostics.slopeInsetPerSideMm ?? null,
        verticalLayout: diagnostics.undersideVerticalLayout ?? null,
        sideProfile: diagnostics.undersideFlush?.sideProfile ?? null,
        ok:
          diagnostics.connectedComponentCount === 1 &&
          diagnostics.finalBoundaryEdges === 0 &&
          diagnostics.finalNonManifoldEdges === 0 &&
          diagnostics.finalDuplicateTriangles === 0 &&
          (diagnostics.undersideFlush?.flushOk ?? true),
      }

      results.push(report)
      console.info('[Gridfinity detailed underside validation]', report)
    } finally {
      blank?.delete?.()
    }
  }

  return results
}

export async function validateSlopeInsetPerSideOptions(wasm) {
  const allResults = []

  for (const inset of SLOPE_INSET_PER_SIDE_OPTIONS) {
    const results = await validateSlopeInsetOption(wasm, inset)
    allResults.push(...results)
  }

  return allResults
}

export async function validateUndersideVerticalDistributionOptions(wasm) {
  const allResults = []

  for (const option of UNDERSIDE_VERTICAL_DISTRIBUTION_OPTIONS) {
    const results = await validateDistributionOption(wasm, option.id)
    allResults.push(...results)
  }

  return allResults
}

async function main() {
  const wasm = await Module()
  wasm.setup()

  const results = await validateDetailedUndersideLayouts(wasm)
  const distributionResults = await validateUndersideVerticalDistributionOptions(wasm)
  const slopeInsetResults = await validateSlopeInsetPerSideOptions(wasm)
  const allOk =
    results.every((result) => result.ok) &&
    distributionResults.every((result) => result.ok) &&
    slopeInsetResults.every((result) => result.ok)

  console.info('[Gridfinity detailed underside validation summary]', {
    allOk,
    results,
    distributionResults,
    slopeInsetResults,
  })

  if (!allOk) {
    process.exitCode = 1
  }
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
