import { getGridfinityCellCenters, GRIDFINITY_UNIT_MM } from './blankBodyLayout.js'
import { buildGridfinityCellBaseManifold } from './buildGridfinityCellBaseManifold.js'
import {
  buildFootPlacementDiagnostics,
} from './createRoundedGridfinityFoot.js'
import {
  buildUndersideConnectorSlabManifold,
  computeHiddenConnectorSlabBounds,
  connectorSlabBelowInteriorFloor,
} from './buildUndersideConnectorSlab.js'
import { buildGridfinityInsertBodyManifold } from './buildGridfinityInsertBodyManifold.js'
import { collectGridfinityTopLipManifolds } from './buildGridfinityTopLipManifold.js'
import { GRIDFINITY_UNDERSIDE_PROFILE } from './undersideProfileParams.js'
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
  const { gridX, gridY, baseHeightMm, widthMm, depthMm } = params
  const floorY = baseHeightMm

  const insertBody = buildGridfinityInsertBodyManifold(wasm, params)
  const bodyBoundsBeforeUnion = getManifoldBounds(insertBody)
  const mainBodyComponentCount = countManifoldComponents(insertBody)

  const cellCenters = getGridfinityCellCenters(gridX, gridY, GRIDFINITY_UNIT_MM)
  const footBuilds = cellCenters.map(({ x, z }) =>
    buildGridfinityCellBaseManifold(wasm, {
      centerX: x,
      centerZ: z,
      gridUnitMm: GRIDFINITY_UNIT_MM,
      connectionMinY: bodyBoundsBeforeUnion.minY,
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

  console.info('[Gridfinity foot placement]', footPlacement)

  const cellBaseParts = footBuilds.map((build) => build.manifold)
  const trianglesInCellBaseParts = sumMeshTriangleCounts(wasm, cellBaseParts)

  let undersideBase = unionManifoldParts(wasm, cellBaseParts)
  assertManifoldValid(wasm, undersideBase, 'Unified Gridfinity cell feet')

  const undersideBaseComponentCountBeforeConnector =
    countManifoldComponents(undersideBase)

  const baseBoundsBeforeUnion = getManifoldBounds(undersideBase)

  const slabBounds = computeHiddenConnectorSlabBounds({
    floorY,
    bodyMinY: bodyBoundsBeforeUnion.minY,
  })

  const maxVisibleFootY = Math.max(...footMetas.map((meta) => meta.visibleMaxY))

  if (maxVisibleFootY > slabBounds.minY + 0.05) {
    throw new Error(
      `Visible foot detail extends into connector band: visible maxY=${maxVisibleFootY.toFixed(3)} connector minY=${slabBounds.minY.toFixed(3)}`,
    )
  }

  const connectorSlab = buildUndersideConnectorSlabManifold(wasm, {
    widthMm,
    depthMm,
    slabBounds,
  })
  assertManifoldValid(wasm, connectorSlab, 'Hidden underside connector slab')

  const connectorSlabComponentCount = countManifoldComponents(connectorSlab)
  const connectorBounds = getManifoldBounds(connectorSlab)

  const boundsSummary = [
    `mainBody ${formatBounds(bodyBoundsBeforeUnion)}`,
    `cellFeet ${formatBounds(baseBoundsBeforeUnion)}`,
    `connector ${formatBounds(connectorBounds)}`,
    `connectorY=[${slabBounds.minY.toFixed(3)}, ${slabBounds.maxY.toFixed(3)}]`,
    `footCount=${footPlacement.generatedFootCount}`,
  ].join('; ')

  const baseConnectorIntersection = measureManifoldSolidIntersection(
    wasm,
    undersideBase,
    connectorSlab,
    'cellFeet ∩ connectorSlab',
  )

  const bodyConnectorIntersection = measureManifoldSolidIntersection(
    wasm,
    insertBody,
    connectorSlab,
    'mainBody ∩ connectorSlab',
  )

  console.info('[Gridfinity blank pre-union bounds]', {
    gridX,
    gridY,
    mainBodyBounds: formatBounds(bodyBoundsBeforeUnion),
    cellFeetBounds: formatBounds(baseBoundsBeforeUnion),
    connectorBounds: formatBounds(connectorBounds),
    connectorMinY: slabBounds.minY,
    connectorMaxY: slabBounds.maxY,
    baseConnectorIntersection,
    bodyConnectorIntersection,
    footPlacement,
  })

  assertSolidIntersection(
    baseConnectorIntersection,
    'cellFeet ∩ connectorSlab',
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

  const connectedUnderside = unionManifoldPair(wasm, undersideBase, connectorSlab)
  assertManifoldValid(wasm, connectedUnderside, 'connectedUnderside')
  const connectedUndersideComponentCount = countManifoldComponents(connectedUnderside)
  assertConnectedUnion(
    connectedUnderside,
    'connectedUnderside (cellFeet ∪ connectorSlab)',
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

  const lipParts = collectGridfinityTopLipManifolds(wasm, params)

  const solidsBeforeFinalUnion = 1 + lipParts.length
  const trianglesBeforeFinalUnion =
    countMeshTriangles(connectedBody.getMesh()) +
    sumMeshTriangleCounts(wasm, lipParts)

  const blank = unionManifoldParts(wasm, [connectedBody, ...lipParts])
  assertManifoldValid(wasm, blank, 'Unified Gridfinity blank')
  assertConnectedUnion(blank, 'Unified Gridfinity blank', boundsSummary)

  const blankMesh = blank.getMesh()
  const blankSummary = summarizeManifoldMesh(blankMesh)
  assertClosedMeshSummary(blankSummary, 'Unified Gridfinity blank')

  const blankBounds = getManifoldBounds(blank)
  const connectedComponentCount = countManifoldComponents(blank)

  const diagnostics = {
    blankGenerator: 'gridfinity-v2',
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
    interiorFloorTopY: baseHeightMm,
    mainBodyMinY: bodyBoundsBeforeUnion.minY,
    mainBodyMaxY: bodyBoundsBeforeUnion.maxY,
    baseMinYBeforeUnion: baseBoundsBeforeUnion.minY,
    baseMaxYBeforeUnion: baseBoundsBeforeUnion.maxY,
    connectorSlabMinY: slabBounds.minY,
    connectorSlabMaxY: slabBounds.maxY,
    connectorSlabThicknessMm: slabBounds.thicknessMm,
    baseConnectorIntersectionVolumeMm3: baseConnectorIntersection.volumeMm3,
    bodyConnectorIntersectionVolumeMm3: bodyConnectorIntersection.volumeMm3,
    footPlacement,
    blankBounds: formatBounds(blankBounds),
    renderedResultMeshes: 1,
  }

  console.info('[Gridfinity blank connection]', diagnostics)

  return { manifold: blank, diagnostics }
}

export function buildGridfinityBlankBodyManifold(wasm, params) {
  return buildGridfinityBlankBodyWithDiagnostics(wasm, params).manifold
}
