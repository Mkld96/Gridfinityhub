import { getManifoldBounds } from '../manifoldMeshBounds.js'
import {
  createAxisAlignedBox,
  measureManifoldSolidIntersection,
  subtractManifold,
  unionManifoldParts,
} from '../manifoldBox.js'
import { PROTOTYPE_BIN_WALL_THICKNESS_MM } from './prototypeBinPreviewConfig.js'
import { deleteManifold, trackManifoldCreated } from './prototypeManifoldLifetime.js'
import {
  describeTopologyFailure,
  inspectManifoldComponents,
  inferComponentBuilderPart,
  logComponentInspection,
  snapshotConstructionStage,
  stagePassesClosedSolid,
} from './prototypeLipTopologyDiagnostics.js'

/** Target vertical overlap between lip bottom and bin wall top (mm). */
export const LIP_WALL_VERTICAL_OVERLAP_MM = 0.2

/** Hidden connection band half-height above/below wall top (mm). */
export const HIDDEN_LIP_CONNECTION_BAND_MM = 0.25

const MIN_INTERSECTION_VOLUME_MM3 = 0.5
const MIN_INTERSECTION_TRIANGLES = 4

function snapshotManifoldStage(manifold, stage) {
  return snapshotConstructionStage(manifold, stage)
}

export function measureLipBodyPlacement({ bin, lipBounds, bodyBounds }) {
  const binWallTopY = bin.wallTopY
  const lipBottomY = lipBounds?.minY ?? null
  const lipTopY = lipBounds?.maxY ?? null
  const verticalGapOrOverlap =
    Number.isFinite(lipBottomY) ? binWallTopY - lipBottomY : null

  const xzOverlap = computeBoundsIntersectionXZ(lipBounds, bodyBounds)

  return {
    binWallTopY,
    lipBottomY,
    lipTopY,
    verticalGapOrOverlap,
    verticalOverlapMm:
      Number.isFinite(verticalGapOrOverlap) && verticalGapOrOverlap > 0
        ? verticalGapOrOverlap
        : 0,
    verticalGapMm:
      Number.isFinite(verticalGapOrOverlap) && verticalGapOrOverlap < 0
        ? -verticalGapOrOverlap
        : 0,
    xzOverlapWidthMm: xzOverlap.width,
    xzOverlapDepthMm: xzOverlap.depth,
    xzOverlaps: xzOverlap.overlaps,
  }
}

function computeBoundsIntersectionXZ(a, b) {
  if (!a || !b) {
    return { overlaps: false, width: 0, depth: 0 }
  }

  const minX = Math.max(a.minX, b.minX)
  const maxX = Math.min(a.maxX, b.maxX)
  const minZ = Math.max(a.minZ, b.minZ)
  const maxZ = Math.min(a.maxZ, b.maxZ)
  const width = maxX - minX
  const depth = maxZ - minZ

  return {
    overlaps: width > 0 && depth > 0,
    width: Math.max(0, width),
    depth: Math.max(0, depth),
  }
}

/**
 * Translate lip so its bottom sits slightly into the bin wall (positive overlap).
 */
export function positionLipOnBinWall(lip, localLipBottom, bin, overlapMm = LIP_WALL_VERTICAL_OVERLAP_MM) {
  const targetLipBottom = bin.wallTopY - overlapMm
  const deltaY = targetLipBottom - localLipBottom
  return lip.translate(0, deltaY, 0)
}

function buildHiddenLipConnectionRing(wasm, bin, overlapMm = LIP_WALL_VERTICAL_OVERLAP_MM) {
  const wallT = PROTOTYPE_BIN_WALL_THICKNESS_MM
  const bandHeight = overlapMm * 2 + HIDDEN_LIP_CONNECTION_BAND_MM
  const centerY = bin.wallTopY - overlapMm + bandHeight / 2

  const outer = trackManifoldCreated(
    'hidden-lip-ring-outer',
    createAxisAlignedBox(wasm, bin.widthMm, bandHeight, bin.depthMm, 0, centerY, 0),
  )

  const innerW = Math.max(1, bin.widthMm - wallT * 2)
  const innerD = Math.max(1, bin.depthMm - wallT * 2)

  const inner = trackManifoldCreated(
    'hidden-lip-ring-inner',
    createAxisAlignedBox(
      wasm,
      innerW,
      bandHeight + 0.12,
      innerD,
      0,
      centerY,
      0,
    ),
  )

  return trackManifoldCreated('hidden-lip-connection-ring', subtractManifold(outer, inner))
}

function intersectionHasSolidVolume(intersectionReport) {
  return (
    intersectionReport &&
    !intersectionReport.empty &&
    intersectionReport.triangleCount >= MIN_INTERSECTION_TRIANGLES &&
    intersectionReport.volumeMm3 >= MIN_INTERSECTION_VOLUME_MM3
  )
}

function formatStageReport(stage) {
  if (!stage?.available) {
    return `${stage.stage}: unavailable`
  }

  return [
    `${stage.stage}:`,
    `components=${stage.connectedComponentCount}`,
    `boundary=${stage.boundaryEdgeCount}`,
    `nonManifold=${stage.nonManifoldEdgeCount}`,
    `triangles=${stage.triangleCount}`,
    `volume=${stage.volumeMm3?.toFixed(3) ?? '—'} mm³`,
  ].join(' ')
}

export function formatFullBinIntegrationFailure(report) {
  const lines = ['Full-bin lip integration failed.']

  for (const stage of report.stages) {
    lines.push(formatStageReport(stage))
  }

  if (report.placement) {
    lines.push(
      `placement: wallTop=${report.placement.binWallTopY?.toFixed(3)} mm lipBottom=${report.placement.lipBottomY?.toFixed(3)} mm overlap=${report.placement.verticalOverlapMm?.toFixed(3)} mm gap=${report.placement.verticalGapMm?.toFixed(3)} mm xz=${report.placement.xzOverlapWidthMm?.toFixed(2)}×${report.placement.xzOverlapDepthMm?.toFixed(2)} mm`,
    )
  }

  if (report.intersection) {
    lines.push(
      `lipBodyIntersection: empty=${report.intersection.empty} triangles=${report.intersection.triangleCount} volume=${report.intersection.volumeMm3?.toFixed(3) ?? '—'} mm³`,
    )
  }

  if (report.hiddenConnectionRingUsed) {
    lines.push('hiddenConnectionRing: used')
  }

  if (report.failedStage) {
    lines.push(`failedStage: ${report.failedStage}`)
  }

  if (report.reason) {
    lines.push(`reason: ${report.reason}`)
  }

  return lines.join('\n')
}

function topologyFailureReason(stage) {
  return describeTopologyFailure(stage) ?? 'Lip topology validation failed.'
}

function logDisconnectedComponents(manifold, label) {
  const components = inspectManifoldComponents(manifold, label).map((report) => ({
    ...report,
    inferredBuilderPart: inferComponentBuilderPart(report),
  }))
  logComponentInspection(label, components)
  return components
}

/**
 * Integrate a valid origin-built lip with the bin body + feet assembly.
 */
export function integrateLipWithFullBin(wasm, {
  lipAtOrigin,
  lipMeta,
  binBodyBeforeLip,
  bin,
}) {
  const stages = []
  let failedStage = null
  let reason = null
  let hiddenConnectionRingUsed = false

  let isolatedLip = lipAtOrigin
  let positionedLip = null
  let connectedLip = null
  let combinedBodyAndLip = null
  let hiddenRing = null

  const isolatedStage = snapshotManifoldStage(isolatedLip, 'isolatedLipBeforeTransform')
  stages.push(isolatedStage)

  if (!stagePassesClosedSolid(isolatedStage)) {
    failedStage = 'isolatedLipBeforeTransform'
    reason = topologyFailureReason(isolatedStage)
    if (isolatedStage.connectedComponentCount > 1) {
      logDisconnectedComponents(isolatedLip, 'isolatedLipBeforeTransform')
    }
    deleteManifold('isolated-lip', isolatedLip)
    return buildIntegrationResult({
      stages,
      failedStage,
      reason,
      hiddenConnectionRingUsed,
      topologyOk: false,
      componentInspection: lipMeta.constructionStages ?? null,
      firstMultiComponentStage: lipMeta.firstMultiComponentStage ?? null,
    })
  }

  const localLipBottom = lipMeta.localLipBottom ?? getManifoldBounds(isolatedLip).minY
  positionedLip = trackManifoldCreated(
    'positioned-lip',
    positionLipOnBinWall(isolatedLip, localLipBottom, bin),
  )
  isolatedLip = null

  const positionedStage = snapshotManifoldStage(positionedLip, 'positionedLip')
  stages.push(positionedStage)

  const binBodyStage = snapshotManifoldStage(binBodyBeforeLip, 'binBodyBeforeLip')
  stages.push(binBodyStage)

  const placement = measureLipBodyPlacement({
    bin,
    lipBounds: positionedStage.bounds,
    bodyBounds: binBodyStage.bounds,
  })

  if (!stagePassesClosedSolid(positionedStage)) {
    failedStage = 'positionedLip'
    reason = topologyFailureReason(positionedStage)
    if (positionedStage.connectedComponentCount > 1) {
      logDisconnectedComponents(positionedLip, 'positionedLip')
    }
    deleteManifold('positioned-lip', positionedLip)
    return buildIntegrationResult({
      stages,
      placement,
      failedStage,
      reason,
      hiddenConnectionRingUsed,
      topologyOk: false,
    })
  }

  let intersection = measureManifoldSolidIntersection(
    wasm,
    positionedLip,
    binBodyBeforeLip,
    'positionedLip∩binBody',
  )

  stages.push({
    stage: 'lipBodyIntersection',
    available: true,
    connectedComponentCount: intersection.empty ? 0 : 1,
    boundaryEdgeCount: null,
    nonManifoldEdgeCount: null,
    triangleCount: intersection.triangleCount,
    volumeMm3: intersection.volumeMm3,
    bounds: null,
  })

  connectedLip = positionedLip
  positionedLip = null

  if (!intersectionHasSolidVolume(intersection)) {
    hiddenRing = buildHiddenLipConnectionRing(wasm, bin)
    hiddenConnectionRingUsed = true

    const ringStage = snapshotManifoldStage(hiddenRing, 'hiddenConnectionRing')
    stages.push(ringStage)

    connectedLip = trackManifoldCreated(
      'connected-lip',
      unionManifoldParts(wasm, [connectedLip, hiddenRing]),
    )
    hiddenRing = null

    intersection = measureManifoldSolidIntersection(
      wasm,
      connectedLip,
      binBodyBeforeLip,
      'connectedLip∩binBody',
    )

    stages.splice(stages.length - 1, 1, {
      stage: 'lipBodyIntersection',
      available: true,
      connectedComponentCount: intersection.empty ? 0 : 1,
      boundaryEdgeCount: null,
      nonManifoldEdgeCount: null,
      triangleCount: intersection.triangleCount,
      volumeMm3: intersection.volumeMm3,
      bounds: null,
    })
  }

  if (!intersectionHasSolidVolume(intersection)) {
    failedStage = 'lipBodyIntersection'
    reason = 'Lip and bin body have no solid volumetric overlap after placement.'
    deleteManifold('connected-lip', connectedLip)
    connectedLip = null
    return buildIntegrationResult({
      stages,
      placement,
      intersection,
      failedStage,
      reason,
      hiddenConnectionRingUsed,
      topologyOk: false,
    })
  }

  const connectedStage = snapshotManifoldStage(connectedLip, 'connectedLip')
  stages.push(connectedStage)

  combinedBodyAndLip = trackManifoldCreated(
    'combined-body-lip',
    unionManifoldParts(wasm, [binBodyBeforeLip, connectedLip]),
  )
  connectedLip = null

  const combinedStage = snapshotManifoldStage(combinedBodyAndLip, 'combinedBodyAndLip')
  stages.push(combinedStage)

  const finalStage = snapshotManifoldStage(combinedBodyAndLip, 'finalFullBin')
  stages.push(finalStage)

  const topologyOk = stagePassesClosedSolid(combinedStage)

  if (!topologyOk) {
    failedStage = 'combinedBodyAndLip'
    reason = topologyFailureReason(combinedStage) ?? 'Union of bin body and lip introduced topology errors.'
    deleteManifold('combined-body-lip', combinedBodyAndLip)
    combinedBodyAndLip = null
  }

  console.info('[Gridfinity full-bin lip integration]', {
    stages,
    placement,
    intersection,
    hiddenConnectionRingUsed,
    topologyOk,
    failedStage,
    reason,
  })

  return buildIntegrationResult({
    manifold: combinedBodyAndLip,
    stages,
    placement,
    intersection,
    failedStage,
    reason,
    hiddenConnectionRingUsed,
    topologyOk,
    lipSummary: {
      boundaryEdgeCount: isolatedStage.boundaryEdgeCount,
      nonManifoldEdgeCount: isolatedStage.nonManifoldEdgeCount,
    },
    lipComponents: isolatedStage.connectedComponentCount,
    positionedLipMeta: {
      worldLipBottom: placement.lipBottomY,
      worldLipTop: placement.lipTopY,
      placementYBase: bin.wallTopY - LIP_WALL_VERTICAL_OVERLAP_MM,
      hiddenConnectionRingUsed,
    },
  })
}

function buildIntegrationResult(result) {
  return {
    ...result,
    failureMessage: result.topologyOk ? null : formatFullBinIntegrationFailure(result),
  }
}

export function cleanupIntegrationManifold(manifold) {
  deleteManifold('integration-manifold', manifold)
}
