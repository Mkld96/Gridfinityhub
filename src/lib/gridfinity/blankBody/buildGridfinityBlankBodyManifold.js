import { getGridfinityCellCenters, GRIDFINITY_UNIT_MM } from './blankBodyLayout.js'
import { perfVerboseLog } from '../../performance/uploadCutoutPerf.js'
import { buildGridfinityCellBaseManifold } from './buildGridfinityCellBaseManifold.js'
import {
  buildFootPlacementDiagnostics,
} from './createRoundedGridfinityFoot.js'
import {
  buildUndersideConnectorSlabManifold,
  computeHiddenConnectorSlabBounds,
  connectorSlabBelowInteriorFloor,
} from './buildUndersideConnectorSlab.js'
import {
  assertUndersideFlushDiagnostics,
  buildUndersideFlushBodyTransitionManifold,
  computeBodyExteriorTargets,
  computeFlushBodyTransitionBounds,
  computeNominalBodyExteriorTargets,
  computePerSideInsets,
  describeUndersideSideProfile,
  measureUndersideConnectionCrossSections,
  measureUndersideFlushDiagnostics,
} from './undersideFlushDiagnostics.js'
import { GRIDFINITY_LEGACY_PROTOTYPE_FOOT_PROFILE, computePrototypeVisibleHeightMm } from './dev/prototypeFootProfile.js'
import {
  computeUndersideVerticalLayout,
  resolveUndersideHeightScale,
} from './undersideHeightScale.js'
import { resolveExteriorFootprintProfile } from './binExteriorFootprint.js'
import { buildGridfinityInsertBodyManifold } from './buildGridfinityInsertBodyManifold.js'
import { collectGridfinityTopLipManifolds } from './buildGridfinityTopLipManifold.js'
import { GRIDFINITY_UNDERSIDE_PROFILE, resolveUndersideStyle } from './undersideProfileParams.js'
import {
  formatBounds,
  getManifoldBounds,
} from './manifoldMeshBounds.js'
import {
  assertClosedMeshSummary,
  countMeshTriangles,
  summarizeManifoldMesh,
} from './meshMeshSummary.js'
import {
  assertManifoldValid,
  measureManifoldSolidIntersection,
  repairManifoldMeshDuplicates,
  sumMeshTriangleCounts,
  unionManifoldPair,
  unionManifoldParts,
} from './manifoldBox.js'

function countManifoldComponents(manifold) {
  if (typeof manifold.decompose !== 'function') {
    return 1
  }

  const parts = manifold.decompose()
  const count = parts.length
  for (const part of parts) {
    part.delete?.()
  }
  return count
}

function assertConnectedUnion(manifold, context, details) {
  const componentCount = countManifoldComponents(manifold)
  if (componentCount !== 1) {
    throw new Error(
      `${context}: expected 1 connected component after union, got ${componentCount}. ${details}`,
    )
  }

  const summary = summarizeManifoldMesh(manifold.getMesh())
  if (summary.boundaryEdgeCount !== 0 || summary.nonManifoldEdgeCount !== 0) {
    throw new Error(
      `${context}: after union expected 0 boundary and 0 non-manifold edges, got boundary=${summary.boundaryEdgeCount} nonManifold=${summary.nonManifoldEdgeCount}. ${details}`,
    )
  }
}

function assertSolidIntersection(measure, context, boundsSummary) {
  if (measure.empty || measure.triangleCount <= 0 || measure.volumeMm3 <= 1e-6) {
    throw new Error(
      `${context}: expected non-empty volumetric intersection, got triangles=${measure.triangleCount} volumeMm3=${measure.volumeMm3.toFixed(6)}. ${boundsSummary}`,
    )
  }
}

/**
 * gridfinityBlank =
 *   (mainBody ∪ (cellFeet ∪ hiddenConnector)) ∪ topLip
 */
export function buildGridfinityBlankBodyWithDiagnostics(wasm, params) {
  const {
    gridX,
    gridY,
    baseHeightMm,
    widthMm,
    depthMm,
    wallHeightMm,
    exteriorFootprintProfile,
    undersideHeightScale,
    undersideVerticalDistribution,
    slopeInsetPerSide,
  } = params
  const undersideStyle = resolveUndersideStyle(params.undersideStyle)
  const heightScale = resolveUndersideHeightScale(undersideHeightScale, undersideStyle)
  const verticalLayout = computeUndersideVerticalLayout({
    baseHeightMm,
    wallHeightMm,
    heightScale,
    gridUnitMm: GRIDFINITY_UNIT_MM,
    widthMm,
    depthMm,
    verticalDistribution: undersideVerticalDistribution,
    slopeInsetPerSide,
    undersideStyle,
  })
  const effectiveBaseHeightMm = verticalLayout.effectiveBaseHeightMm
  const floorY = effectiveBaseHeightMm

  const insertBody = buildGridfinityInsertBodyManifold(wasm, {
    ...params,
    baseHeightMm: effectiveBaseHeightMm,
    exteriorFootprintProfile,
  })
  const bodyBoundsBeforeUnion = getManifoldBounds(insertBody)
  const mainBodyComponentCount = countManifoldComponents(insertBody)

  const cellCenters = getGridfinityCellCenters(gridX, gridY, GRIDFINITY_UNIT_MM)
  const footBuilds = cellCenters.map(({ x, z }) =>
    buildGridfinityCellBaseManifold(wasm, {
      centerX: x,
      centerZ: z,
      gridUnitMm: GRIDFINITY_UNIT_MM,
      connectionMinY: bodyBoundsBeforeUnion.minY,
      undersideStyle,
      footProfile:
        undersideStyle === 'detailed' ? verticalLayout.footProfile : undefined,
    }),
  )

  const footMetas = footBuilds.map((build) => build.meta)
  const footPlacement = buildFootPlacementDiagnostics(gridX, gridY, footMetas)

  if (!footPlacement.footCountMatchesGrid) {
    throw new Error(
      `Foot count mismatch: expected ${footPlacement.expectedFootCount}, got ${footPlacement.generatedFootCount}.`,
    )
  }

  if (!footPlacement.allFeetInsideCells) {
    throw new Error(
      `One or more feet extend outside their 42 mm cell: ${JSON.stringify(footPlacement.feet.filter((f) => f.extendsOutsideCell))}`,
    )
  }

  perfVerboseLog('[Gridfinity foot placement]', footPlacement)

  const cellBaseParts = footBuilds.map((build) => build.manifold)
  const trianglesInCellBaseParts = sumMeshTriangleCounts(wasm, cellBaseParts)

  let undersideBase = unionManifoldParts(wasm, cellBaseParts)
  assertManifoldValid(wasm, undersideBase, 'Unified Gridfinity cell feet')

  const undersideBaseComponentCountBeforeConnector =
    countManifoldComponents(undersideBase)

  const baseBoundsBeforeUnion = getManifoldBounds(undersideBase)

  const maxVisibleFootY = Math.max(...footMetas.map((meta) => meta.visibleMaxY))
  const referenceVisibleUpperWidthMm =
    footMetas[0]?.visibleUpperWidthMm ??
    footMetas[0]?.prototypeMeta?.visibleUpperWidthMm ??
    null

  let undersideWithFlush = undersideBase
  let flushTransition = null
  let flushBounds = null
  let flushTransitionBounds = null
  let feetToFlushIntersection = null

  if (undersideStyle === 'detailed') {
    flushTransitionBounds = computeFlushBodyTransitionBounds({
      visibleTopY: maxVisibleFootY,
      bodyMinY: bodyBoundsBeforeUnion.minY,
      flushTransitionTopOverlapMm: verticalLayout.flushTransitionTopOverlapMm,
      footUnionOverlapMm: verticalLayout.footProfile.regionUnionOverlapMm,
    })

    flushTransition = buildUndersideFlushBodyTransitionManifold(wasm, {
      bodyBounds: bodyBoundsBeforeUnion,
      feetBounds: baseBoundsBeforeUnion,
      transitionBounds: flushTransitionBounds,
      exteriorFootprintProfile,
      widthMm,
      depthMm,
      collarHeightMm: verticalLayout.collarHeightMm,
    })
    assertManifoldValid(wasm, flushTransition, 'Underside flush body transition')
    flushBounds = getManifoldBounds(flushTransition)

    const preUnionInsets = computePerSideInsets(flushBounds, bodyBoundsBeforeUnion)
    perfVerboseLog('[Gridfinity underside pre-union insets]', {
      bodyBounds: bodyBoundsBeforeUnion,
      upperConnectionBounds: flushBounds,
      perSideInsets: preUnionInsets,
      bodyTargets: computeBodyExteriorTargets(bodyBoundsBeforeUnion),
    })

    feetToFlushIntersection = measureManifoldSolidIntersection(
      wasm,
      undersideBase,
      flushTransition,
      'cellFeet ∩ flushTransition',
    )

    undersideWithFlush = unionManifoldPair(wasm, undersideBase, flushTransition)
    assertManifoldValid(wasm, undersideWithFlush, 'cellFeet ∪ flushTransition')
  }

  const undersideBoundsBeforeConnector = getManifoldBounds(undersideWithFlush)

  const slabBounds = computeHiddenConnectorSlabBounds({
    floorY,
    bodyMinY: bodyBoundsBeforeUnion.minY,
  })

  if (maxVisibleFootY > slabBounds.minY + 0.05) {
    throw new Error(
      `Visible foot detail extends into connector band: visible maxY=${maxVisibleFootY.toFixed(3)} connector minY=${slabBounds.minY.toFixed(3)}`,
    )
  }

  const bodyExterior = computeNominalBodyExteriorTargets(widthMm, depthMm)

  const connectorSlab = buildUndersideConnectorSlabManifold(wasm, {
    widthMm: bodyExterior.targetWidthMm,
    depthMm: bodyExterior.targetDepthMm,
    slabBounds,
    centerX: bodyExterior.targetCenterX,
    centerZ: bodyExterior.targetCenterZ,
    roundedFootprint: undersideStyle === 'detailed',
    exteriorFootprintProfile,
  })
  assertManifoldValid(wasm, connectorSlab, 'Hidden underside connector slab')

  const connectorSlabComponentCount = countManifoldComponents(connectorSlab)
  const connectorBounds = getManifoldBounds(connectorSlab)

  const boundsSummary = [
    `mainBody ${formatBounds(bodyBoundsBeforeUnion)}`,
    `cellFeet ${formatBounds(baseBoundsBeforeUnion)}`,
    undersideStyle === 'detailed'
      ? `flushTransition ${formatBounds(flushBounds)}`
      : null,
    `undersideBeforeConnector ${formatBounds(undersideBoundsBeforeConnector)}`,
    `connector ${formatBounds(connectorBounds)}`,
    `connectorY=[${slabBounds.minY.toFixed(3)}, ${slabBounds.maxY.toFixed(3)}]`,
    `footCount=${footPlacement.generatedFootCount}`,
  ]
    .filter(Boolean)
    .join('; ')

  if (feetToFlushIntersection) {
    assertSolidIntersection(
      feetToFlushIntersection,
      'cellFeet ∩ flushTransition',
      boundsSummary,
    )
  }

  const baseConnectorIntersection = measureManifoldSolidIntersection(
    wasm,
    undersideWithFlush,
    connectorSlab,
    'underside ∩ connectorSlab',
  )

  const bodyConnectorIntersection = measureManifoldSolidIntersection(
    wasm,
    insertBody,
    connectorSlab,
    'mainBody ∩ connectorSlab',
  )

  let undersideFlush = null

  perfVerboseLog('[Gridfinity blank pre-union bounds]', {
    gridX,
    gridY,
    undersideStyle,
    mainBodyBounds: formatBounds(bodyBoundsBeforeUnion),
    cellFeetBounds: formatBounds(baseBoundsBeforeUnion),
    flushTransitionBounds: flushBounds ? formatBounds(flushBounds) : null,
    undersideBoundsBeforeConnector: formatBounds(undersideBoundsBeforeConnector),
    connectorBounds: formatBounds(connectorBounds),
    connectorMinY: slabBounds.minY,
    connectorMaxY: slabBounds.maxY,
    feetToFlushIntersection,
    baseConnectorIntersection,
    bodyConnectorIntersection,
    undersideFlush,
    footPlacement,
  })

  assertSolidIntersection(
    baseConnectorIntersection,
    'underside ∩ connectorSlab',
    boundsSummary,
  )
  assertSolidIntersection(
    bodyConnectorIntersection,
    'mainBody ∩ connectorSlab',
    boundsSummary,
  )

  if (!connectorSlabBelowInteriorFloor(slabBounds, floorY)) {
    throw new Error(
      `Connector slab maxY=${slabBounds.maxY.toFixed(3)} extends above interior floor (floorY=${floorY}). ${boundsSummary}`,
    )
  }

  const connectedUnderside = unionManifoldPair(wasm, undersideWithFlush, connectorSlab)
  assertManifoldValid(wasm, connectedUnderside, 'connectedUnderside')
  const connectedUndersideComponentCount = countManifoldComponents(connectedUnderside)
  assertConnectedUnion(
    connectedUnderside,
    'connectedUnderside (underside ∪ connectorSlab)',
    boundsSummary,
  )

  const undersideMesh = connectedUnderside.getMesh()
  const undersideSummary = summarizeManifoldMesh(undersideMesh)
  assertClosedMeshSummary(undersideSummary, 'connectedUnderside')

  const connectedBody = unionManifoldPair(wasm, insertBody, connectedUnderside)
  assertManifoldValid(wasm, connectedBody, 'connectedBody')
  const connectedBodyComponentCount = countManifoldComponents(connectedBody)
  assertConnectedUnion(
    connectedBody,
    'connectedBody (mainBody ∪ connectedUnderside)',
    boundsSummary,
  )

  if (undersideStyle === 'detailed' && flushBounds) {
    const crossSections = measureUndersideConnectionCrossSections(
      connectedBody.getMesh(),
      flushTransitionBounds,
      bodyBoundsBeforeUnion,
    )

    undersideFlush = measureUndersideFlushDiagnostics({
      bodyBounds: bodyBoundsBeforeUnion,
      feetBounds: baseBoundsBeforeUnion,
      flushBounds,
      connectorBounds,
      visibleUpperWidthMm: referenceVisibleUpperWidthMm,
      exteriorFootprintProfile,
      crossSectionInsets: crossSections,
    })

    undersideFlush.crossSections = crossSections

    const nominalBodyMinY = baseHeightMm - GRIDFINITY_UNDERSIDE_PROFILE.bodyUnionOverlapMm

    const legacyTransitionBounds = computeFlushBodyTransitionBounds({
      visibleTopY: computePrototypeVisibleHeightMm(
        GRIDFINITY_LEGACY_PROTOTYPE_FOOT_PROFILE,
      ),
      bodyMinY: nominalBodyMinY,
      flushTransitionTopOverlapMm: GRIDFINITY_UNDERSIDE_PROFILE.bodyUnionOverlapMm,
    })

    undersideFlush.sideProfile = describeUndersideSideProfile({
      footProfile: verticalLayout.footProfile,
      transitionBounds: flushTransitionBounds,
      bodyMinY: bodyBoundsBeforeUnion.minY,
      collarHeightMm: verticalLayout.collarHeightMm,
      verticalLayout,
      legacyFootProfile: GRIDFINITY_LEGACY_PROTOTYPE_FOOT_PROFILE,
      legacyTransitionBounds,
    })

    undersideFlush.verticalLayout = verticalLayout

    perfVerboseLog('[Gridfinity underside flush]', undersideFlush)
    assertUndersideFlushDiagnostics(undersideFlush)
  }

  const lipParts = collectGridfinityTopLipManifolds(wasm, {
    ...params,
    baseHeightMm: effectiveBaseHeightMm,
  })

  const solidsBeforeFinalUnion = 1 + lipParts.length
  const trianglesBeforeFinalUnion =
    countMeshTriangles(connectedBody.getMesh()) +
    sumMeshTriangleCounts(wasm, lipParts)

  const blank = unionManifoldParts(wasm, [connectedBody, ...lipParts])
  assertManifoldValid(wasm, blank, 'Unified Gridfinity blank')
  assertConnectedUnion(blank, 'Unified Gridfinity blank', boundsSummary)

  const repairedBlank = repairManifoldMeshDuplicates(wasm, blank)
  assertManifoldValid(wasm, repairedBlank, 'Unified Gridfinity blank (repaired mesh)')

  const blankMesh = repairedBlank.getMesh()
  const blankSummary = summarizeManifoldMesh(blankMesh)
  assertClosedMeshSummary(blankSummary, 'Unified Gridfinity blank')

  const blankBounds = getManifoldBounds(repairedBlank)
  const connectedComponentCount = countManifoldComponents(repairedBlank)

  const diagnostics = {
    blankGenerator: 'gridfinity-v2',
    undersideStyle,
    undersideHeightScale: heightScale,
    undersideVerticalDistribution:
      verticalLayout.verticalDistribution?.id ?? null,
    slopeInsetPerSideMm: verticalLayout.slopeInsetPerSideMm ?? null,
    undersideVerticalLayout: verticalLayout,
    exteriorFootprintProfile: resolveExteriorFootprintProfile(exteriorFootprintProfile),
    baseCellCount: cellCenters.length,
    manifoldSolidsBeforeBaseUnion: cellCenters.length,
    manifoldSolidsBeforeFinalUnion: solidsBeforeFinalUnion,
    trianglesInCellBaseParts,
    trianglesAfterBaseUnion: undersideSummary.triangleCount,
    trianglesBeforeFinalUnion,
    trianglesAfterFinalUnion: blankSummary.triangleCount,
    finalBoundaryEdges: blankSummary.boundaryEdgeCount,
    finalNonManifoldEdges: blankSummary.nonManifoldEdgeCount,
    finalDuplicateTriangles: blankSummary.duplicateTriangleCount,
    connectedComponentCount,
    undersideBaseComponentCountBeforeConnector,
    connectorSlabComponentCount,
    connectedUndersideComponentCount,
    mainBodyComponentCount,
    connectedBodyComponentCount,
    interiorFloorTopY: effectiveBaseHeightMm,
    nominalInteriorFloorTopY: baseHeightMm,
    mainBodyMinY: bodyBoundsBeforeUnion.minY,
    mainBodyMaxY: bodyBoundsBeforeUnion.maxY,
    baseMinYBeforeUnion: baseBoundsBeforeUnion.minY,
    baseMaxYBeforeUnion: baseBoundsBeforeUnion.maxY,
    connectorSlabMinY: slabBounds.minY,
    connectorSlabMaxY: slabBounds.maxY,
    connectorSlabThicknessMm: slabBounds.thicknessMm,
    baseConnectorIntersectionVolumeMm3: baseConnectorIntersection.volumeMm3,
    bodyConnectorIntersectionVolumeMm3: bodyConnectorIntersection.volumeMm3,
    feetToFlushIntersectionVolumeMm3: feetToFlushIntersection?.volumeMm3 ?? null,
    undersideFlush,
    footPlacement,
    blankBounds: formatBounds(blankBounds),
    renderedResultMeshes: 1,
  }

  perfVerboseLog('[Gridfinity blank connection]', diagnostics)

  perfVerboseLog('[Gridfinity underside validation]', {
    layout: `${gridX}x${gridY}`,
    undersideStyle,
    approvedFootCount: footPlacement.generatedFootCount,
    feetGroupComponentCount: undersideBaseComponentCountBeforeConnector,
    feetToFlushIntersectionVolumeMm3: feetToFlushIntersection?.volumeMm3 ?? null,
    feetToConnectorIntersectionVolumeMm3: baseConnectorIntersection.volumeMm3,
    connectorToBodyIntersectionVolumeMm3: bodyConnectorIntersection.volumeMm3,
    flushOk: undersideFlush?.flushOk ?? null,
    finalComponentCount: connectedComponentCount,
    boundaryEdgeCount: blankSummary.boundaryEdgeCount,
    nonManifoldEdgeCount: blankSummary.nonManifoldEdgeCount,
    triangleCount: blankSummary.triangleCount,
  })

  return { manifold: repairedBlank, diagnostics }
}

export function buildGridfinityBlankBodyManifold(wasm, params) {
  return buildGridfinityBlankBodyWithDiagnostics(wasm, params).manifold
}
