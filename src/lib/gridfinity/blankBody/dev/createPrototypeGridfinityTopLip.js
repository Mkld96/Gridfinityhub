import {
  assertPrototypeLipPreset,
  computeAverageRimThicknessMm,
  computeInnerProfileHeights,
  computeMeasuredInnerSlopeReachPerSideMm,
  computeMinimumMaterialThicknessMm,
  computeOuterOverhangMm,
  computeVisibleLipThicknessMm,
  getPrototypeLipPreset,
  scaleLipPresetForBin,
} from './prototypeLipProfile.js'
import {
  extrudeRoundedSquareAlongY,
  scaleCornerRadiusForWidth,
} from './roundedSquareCrossSection.js'
import { subtractManifold, unionManifoldParts } from '../manifoldBox.js'
import { getManifoldBounds } from '../manifoldMeshBounds.js'
import {
  findFirstMultiComponentStage,
  inferComponentBuilderPart,
  inspectManifoldComponents,
  logComponentInspection,
  logConstructionStages,
  logPairIntersection,
  snapshotConstructionStage,
} from './prototypeLipTopologyDiagnostics.js'
import { trackManifoldCreated } from './prototypeManifoldLifetime.js'
import { runIsolatedLipComponentDiagnostics } from './prototypeLipComponentDiagnostics.js'

/** Manifold builder vertical axis after CrossSection extrude + 90° X rotation. */
export const LIP_BUILDER_VERTICAL_AXIS = '+Y'

/**
 * Named lip profile heights in builder-local coordinates (lipBottom = 0).
 */
export function resolveLipProfileHeights(preset) {
  const lipBottomHeight = 0
  const slopeEndHeight = preset.lowerInnerVerticalWallHeightMm
  const lipTopHeight = preset.totalHeightMm

  return {
    lipBottomHeight,
    slopeEndHeight,
    lipTopHeight,
    topRimBandBottomHeight: slopeEndHeight,
    innerSlopeBandBottomHeight: slopeEndHeight,
    innerSlopeBandTopHeight: lipTopHeight,
  }
}

export function logLipProfileLoopHeights(preset, heights) {
  const { lipBottomHeight, slopeEndHeight, lipTopHeight } = heights

  console.info('[Gridfinity lip profile loop heights]', {
    builderVerticalAxis: LIP_BUILDER_VERTICAL_AXIS,
    outerBottomLoop: lipBottomHeight,
    innerBottomLoop: lipBottomHeight,
    innerSlopeEndLoop: slopeEndHeight,
    outerTopLoop: lipTopHeight,
    innerTopLoop: lipTopHeight,
    topInnerOpeningMm: preset.innerTopSizeMm,
    slopeEndInnerOpeningMm: preset.innerSlopeEndSizeMm,
    bottomInnerOpeningMm: preset.innerBottomSizeMm,
    ordering:
      lipBottomHeight < slopeEndHeight && slopeEndHeight < lipTopHeight
        ? 'lipBottom < slopeEnd < lipTop'
        : 'INVALID',
  })
}

/**
 * Constant-width outer shell — one continuous extrusion for the full lip height.
 */
function buildOuterShell(wasm, preset, heights) {
  const {
    segmentsPerCorner,
    outerVerticalSizeMm,
    outerTopSizeMm,
    cornerRadiusMm,
    outerSizeMm,
  } = preset

  const { lipBottomHeight, lipTopHeight } = heights
  const outerWidth = outerVerticalSizeMm ?? outerTopSizeMm
  const outerCorner = scaleCornerRadiusForWidth(
    cornerRadiusMm,
    outerWidth,
    outerSizeMm,
  )

  return trackManifoldCreated(
    'outer-lip-solid',
    extrudeRoundedSquareAlongY(wasm, {
      widthMm: outerWidth,
      cornerRadiusMm: outerCorner,
      segmentsPerCorner,
      heightMm: lipTopHeight - lipBottomHeight,
      yBase: lipBottomHeight,
    }),
  )
}

/**
 * Inner cutter (lipBottom → lipTop):
 * 1. vertical innerBottomLoop (= innerSlopeEndLoop) from lip bottom to slope end
 * 2. loft innerSlopeEndLoop → innerTopLoop in the upper band (opening expands downward)
 *
 * Sections overlap at the slope junction by booleanOverlap so the cutter is one solid.
 */
function buildInnerCutter(wasm, preset, overlap, heights) {
  const {
    segmentsPerCorner,
    slopeLoftDivisions,
    innerBottomSizeMm,
    innerTopSizeMm,
    cornerRadiusMm,
    outerSizeMm,
  } = preset

  const { lipBottomHeight, slopeEndHeight, lipTopHeight } = heights
  const lowerWallHeight = slopeEndHeight - lipBottomHeight
  const slopeBandHeight = lipTopHeight - slopeEndHeight
  const junctionOverlap = overlap

  const innerSlopeEndCorner = scaleCornerRadiusForWidth(
    cornerRadiusMm,
    innerBottomSizeMm,
    outerSizeMm,
  )

  const slopeTopScale = innerTopSizeMm / innerBottomSizeMm

  const lowerCutter = trackManifoldCreated(
    'inner-cutter-lower-wall',
    extrudeRoundedSquareAlongY(wasm, {
      widthMm: innerBottomSizeMm,
      cornerRadiusMm: innerSlopeEndCorner,
      segmentsPerCorner,
      heightMm: lowerWallHeight + junctionOverlap,
      yBase: lipBottomHeight - overlap,
    }),
  )

  const upperCutter = trackManifoldCreated(
    'inner-cutter-upper-slope',
    extrudeRoundedSquareAlongY(wasm, {
      widthMm: innerBottomSizeMm,
      cornerRadiusMm: innerSlopeEndCorner,
      segmentsPerCorner,
      heightMm: slopeBandHeight + junctionOverlap,
      yBase: slopeEndHeight - junctionOverlap - overlap,
      scaleTop: slopeTopScale,
      loftDivisions: slopeLoftDivisions,
    }),
  )

  logPairIntersection(wasm, lowerCutter, upperCutter, 'innerCutterLower∩innerCutterUpper')

  return trackManifoldCreated(
    'inner-cutter',
    unionManifoldParts(wasm, [lowerCutter, upperCutter]),
  )
}

/**
 * Gridfinity top lip ring (outer − inner). Optional bin scaling and Y placement.
 */
export function createPrototypeGridfinityTopLip(
  wasm,
  presetId = 'default',
  { placementYBase = 0, binGrid = null, applyPlacement = true } = {},
) {
  if (presetId === 'none') {
    return {
      manifold: null,
      meta: {
        presetId: 'none',
        hasGeometry: false,
      },
    }
  }

  let preset = getPrototypeLipPreset(presetId)
  if (binGrid?.gridX != null && binGrid?.gridY != null) {
    preset = scaleLipPresetForBin(preset, binGrid.gridX, binGrid.gridY)
  }
  assertPrototypeLipPreset(preset)

  const overlap = preset.booleanOverlapMm
  const profileHeights = computeInnerProfileHeights(preset)
  const lipHeights = resolveLipProfileHeights(preset)
  logLipProfileLoopHeights(preset, lipHeights)

  const measuredInnerSlopeReachPerSideMm = computeMeasuredInnerSlopeReachPerSideMm(preset)
  const constructionStages = []

  const outerShell = buildOuterShell(wasm, preset, lipHeights)
  constructionStages.push(
    snapshotConstructionStage(outerShell, 'A_outerLipSolid', 'outer-lip-solid'),
  )

  const innerCutter = buildInnerCutter(wasm, preset, overlap, lipHeights)
  constructionStages.push(
    snapshotConstructionStage(innerCutter, 'B_innerCutter', 'inner-cutter'),
  )

  let visibleLip = trackManifoldCreated(
    'visible-lip-ring',
    subtractManifold(outerShell, innerCutter),
  )
  constructionStages.push(
    snapshotConstructionStage(visibleLip, 'C_visibleLipAfterSubtract', 'visible-lip-ring'),
  )

  const firstSplitStage = findFirstMultiComponentStage(constructionStages)
  if (firstSplitStage) {
    const componentReports = inspectManifoldComponents(visibleLip, 'visible-lip-ring').map(
      (report) => ({
        ...report,
        inferredBuilderPart: inferComponentBuilderPart(report),
      }),
    )
    logComponentInspection('visibleLipAfterSubtract', componentReports)
  }

  logConstructionStages(constructionStages)

  const componentDiagnostics = runIsolatedLipComponentDiagnostics(
    wasm,
    visibleLip,
    constructionStages,
  )

  let lip = visibleLip

  const localBounds = getManifoldBounds(lip)
  const localLipBottom = localBounds.minY
  const localLipTop = localBounds.maxY

  let worldBounds = localBounds
  let worldLipBottom = localLipBottom
  let worldLipTop = localLipTop
  let effectivePlacementYBase = placementYBase

  if (applyPlacement) {
    lip = lip.translate(0, placementYBase - localLipBottom, 0)
    worldBounds = getManifoldBounds(lip)
    worldLipBottom = worldBounds.minY
    worldLipTop = worldBounds.maxY
    effectivePlacementYBase = placementYBase
  }

  constructionStages.push(
    snapshotConstructionStage(lip, 'F_finalIsolatedLip', 'final-isolated-lip'),
  )

  const lipProfileMarkers = applyPlacement
    ? {
        lipTop: { x: 0, y: effectivePlacementYBase + preset.totalHeightMm, z: 0 },
        innerSlopeEnd: { x: 0, y: effectivePlacementYBase + lipHeights.slopeEndHeight, z: 0 },
        lipBottom: { x: 0, y: effectivePlacementYBase, z: 0 },
      }
    : {
        lipTop: { x: 0, y: lipHeights.lipTopHeight, z: 0 },
        innerSlopeEnd: { x: 0, y: lipHeights.slopeEndHeight, z: 0 },
        lipBottom: { x: 0, y: lipHeights.lipBottomHeight, z: 0 },
      }

  if (applyPlacement) {
    console.info('[Gridfinity lip placement]', {
      builderVerticalAxis: LIP_BUILDER_VERTICAL_AXIS,
      localLipBottom,
      localLipTop,
      worldLipBottom,
      worldLipTop,
      binWallTopY: placementYBase,
      cavityOpeningY: placementYBase,
      lipBottomMeetsWallTop: Math.abs(worldLipBottom - placementYBase) < 0.08,
      lipUpright: worldLipTop > worldLipBottom,
      firstMultiComponentStage: firstSplitStage,
    })
  }

  const outerSpanX = worldBounds.maxX - worldBounds.minX
  const outerSpanZ = worldBounds.maxZ - worldBounds.minZ

  const meta = {
    presetId: preset.id,
    hasGeometry: true,
    outerWidthMm: preset.outerSizeMm,
    outerDepthMm: preset.outerSizeMm,
    innerOpeningWidthMm: preset.innerOpeningSizeMm,
    innerOpeningDepthMm: preset.innerOpeningSizeMm,
    innerTopSizeMm: preset.innerTopSizeMm,
    innerSlopeEndSizeMm: preset.innerSlopeEndSizeMm,
    innerBottomSizeMm: preset.innerBottomSizeMm,
    measuredInnerSlopeReachPerSideMm,
    slopeStartsAtTop: profileHeights.slopeStartsAtTop,
    slopeStartHeightMm: profileHeights.slopeStartHeightMm,
    slopeEndHeightMm: profileHeights.slopeEndHeightMm,
    lowerVerticalInnerWallHeightMm: profileHeights.lowerVerticalInnerWallHeightMm,
    lipBottomHeight: lipHeights.lipBottomHeight,
    slopeEndHeight: lipHeights.slopeEndHeight,
    lipTopHeight: lipHeights.lipTopHeight,
    outerVerticalSizeMm: preset.outerVerticalSizeMm,
    outerBottomSizeMm: preset.outerBottomSizeMm,
    outerTopSizeMm: preset.outerTopSizeMm,
    totalHeightMm: preset.totalHeightMm,
    innerSlopeHeightMm: preset.innerSlopeHeightMm,
    topRimHeightMm: preset.topRimHeightMm,
    visibleLipThicknessMm: computeVisibleLipThicknessMm(preset),
    averageRimThicknessMm: computeAverageRimThicknessMm(preset),
    outerOverhangMm: computeOuterOverhangMm(preset),
    minimumMaterialThicknessMm: computeMinimumMaterialThicknessMm(preset),
    rimWidthMm: preset.rimWidthMm,
    cornerRadiusMm: preset.cornerRadiusMm,
    segmentsPerCorner: preset.segmentsPerCorner,
    measuredOuterSpanX: outerSpanX,
    measuredOuterSpanZ: outerSpanZ,
    centerY: applyPlacement
      ? effectivePlacementYBase + preset.totalHeightMm / 2
      : preset.totalHeightMm / 2,
    placementYBase: applyPlacement ? effectivePlacementYBase : null,
    localLipBottom,
    localLipTop,
    worldLipBottom,
    worldLipTop,
    lipProfileMarkers,
    constructionStages,
    firstMultiComponentStage: firstSplitStage,
    componentDiagnostics,
    preset,
  }

  return { manifold: lip, meta }
}
