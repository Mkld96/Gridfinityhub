import {
  computePrototypeVisibleHeightMm,
  getPrototypeFootProfile,
  maxPrototypeFootprintWidthMm,
  resolvePrototypeFootWidths,
} from './prototypeFootProfile.js'
import {
  extrudeRoundedSquareAlongY,
  getRoundedSquareProfileMetrics,
  scaleCornerRadiusForWidth,
} from './roundedSquareCrossSection.js'
import { unionManifoldParts } from '../manifoldBox.js'

function buildLevelCornerMetrics(
  profile,
  widthMm,
  referenceWidthMm,
  baseCornerRadiusMm = profile.cornerRadiusMm,
) {
  const cornerRadiusMm = scaleCornerRadiusForWidth(
    baseCornerRadiusMm,
    widthMm,
    referenceWidthMm,
  )
  return getRoundedSquareProfileMetrics(
    widthMm,
    cornerRadiusMm,
    profile.segmentsPerCorner,
  )
}

/**
 * Isolated 1×1 Gridfinity underside foot: three visible rounded-square regions + hidden connector.
 */
export function createPrototypeRoundedGridfinityFoot(
  wasm,
  {
    centerX = 0,
    centerZ = 0,
    gridUnitMm,
    connectionMinY,
    includeNeck = true,
    profile: profileOverride,
  },
) {
  const profile = profileOverride ?? getPrototypeFootProfile(gridUnitMm)
  const segmentsPerCorner = profile.segmentsPerCorner
  const overlap = profile.regionUnionOverlapMm

  const widths = resolvePrototypeFootWidths(profile, gridUnitMm)
  const {
    bottomPadWidth,
    stepWidth,
    visibleUpperWidth,
    hiddenConnectorWidth,
    visibleWidthSequence,
  } = widths

  const referenceWidthMm = bottomPadWidth
  const padCorner = buildLevelCornerMetrics(profile, bottomPadWidth, referenceWidthMm)
  const stepCorner = buildLevelCornerMetrics(profile, stepWidth, referenceWidthMm)
  const upperCorner = buildLevelCornerMetrics(
    profile,
    visibleUpperWidth,
    referenceWidthMm,
  )
  const hiddenCorner = buildLevelCornerMetrics(
    profile,
    hiddenConnectorWidth,
    referenceWidthMm,
    profile.hiddenNeckCornerRadiusMm,
  )

  const solids = []
  let yCursor = 0

  solids.push(
    extrudeRoundedSquareAlongY(wasm, {
      widthMm: bottomPadWidth,
      heightMm: profile.bottomPadHeightMm,
      cornerRadiusMm: padCorner.cornerRadiusMm,
      segmentsPerCorner,
      yBase: yCursor,
    }),
  )

  yCursor += profile.bottomPadHeightMm - overlap

  if (profile.stepHeightMm > 0.01) {
    solids.push(
      extrudeRoundedSquareAlongY(wasm, {
        widthMm: stepWidth,
        heightMm: profile.stepHeightMm,
        cornerRadiusMm: stepCorner.cornerRadiusMm,
        segmentsPerCorner,
        yBase: yCursor,
      }),
    )

    yCursor += profile.stepHeightMm - overlap
  }

  if (profile.slopeHeightMm > 0.01) {
    const slopeScaleTop = visibleUpperWidth / stepWidth
    solids.push(
      extrudeRoundedSquareAlongY(wasm, {
        widthMm: stepWidth,
        heightMm: profile.slopeHeightMm,
        cornerRadiusMm: stepCorner.cornerRadiusMm,
        segmentsPerCorner,
        yBase: yCursor,
        scaleTop: slopeScaleTop,
        loftDivisions: profile.slopeLoftDivisions,
      }),
    )

    yCursor += profile.slopeHeightMm
  }

  const visibleTopY = yCursor
  let neckTopY = visibleTopY
  let neckHeight = 0

  if (includeNeck && connectionMinY != null) {
    neckTopY = connectionMinY + profile.forcedBodyOverlapMm
    neckHeight = Math.max(0.25, neckTopY - visibleTopY)

    if (neckHeight > 0.01) {
      solids.push(
        extrudeRoundedSquareAlongY(wasm, {
          widthMm: hiddenConnectorWidth,
          heightMm: neckHeight,
          cornerRadiusMm: hiddenCorner.cornerRadiusMm,
          segmentsPerCorner,
          yBase: visibleTopY - overlap,
        }),
      )
    }
  }

  let foot = unionManifoldParts(wasm, solids)
  foot = foot.translate(centerX, 0, centerZ)

  const footprint = maxPrototypeFootprintWidthMm(widths)
  const halfCell = gridUnitMm / 2
  const halfFoot = footprint / 2
  const cellMinX = centerX - halfCell
  const cellMaxX = centerX + halfCell
  const cellMinZ = centerZ - halfCell
  const cellMaxZ = centerZ + halfCell
  const footMinX = centerX - halfFoot
  const footMaxX = centerX + halfFoot
  const footMinZ = centerZ - halfFoot
  const footMaxZ = centerZ + halfFoot

  const visibleHeightMm = computePrototypeVisibleHeightMm(profile)

  return {
    manifold: foot,
    meta: {
      centerX,
      centerZ,
      gridUnitMm,
      bottomPadWidthMm: bottomPadWidth,
      stepWidthMm: stepWidth,
      visibleUpperWidthMm: visibleUpperWidth,
      hiddenConnectorWidthMm: hiddenConnectorWidth,
      visibleWidthSequence,
      segmentsPerCorner,
      verticesPerLoop: padCorner.verticesPerLoop,
      cornerMetricsByLevel: {
        bottomPad: padCorner,
        step: stepCorner,
        visibleUpper: upperCorner,
        hiddenConnector: hiddenCorner,
      },
      visibleHeightMm,
      visibleTopY,
      totalHeightMm: includeNeck ? neckTopY : visibleHeightMm,
      neckTopY,
      neckHeight,
      extendsOutsideCell: !(
        footMinX >= cellMinX - 0.02 &&
        footMaxX <= cellMaxX + 0.02 &&
        footMinZ >= cellMinZ - 0.02 &&
        footMaxZ <= cellMaxZ + 0.02
      ),
    },
  }
}
