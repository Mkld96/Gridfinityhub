import { PREVIEW_CORNER_RADIUS_MM } from '../previewBinLayout.js'
import { GRIDFINITY_UNDERSIDE_PROFILE } from './undersideProfileParams.js'
import {
  computePrototypeVisibleHeightMm,
  describePrototypeFootSideProfileStages,
  getPrototypeFootProfile,
} from './dev/prototypeFootProfile.js'
import {
  estimateNominalCornerWallThicknessMm,
  extrudeExteriorFootprintAlongY,
  EXTERIOR_FOOTPRINT_PROFILES,
  FLUSH_BODY_COLLAR_HEIGHT_MM,
  getExteriorFootprintMetrics,
  getProductionExteriorFootprintSpec,
  resolveExteriorCornerRadiusMm,
  resolveExteriorFootprintProfile,
  resolveSquircleExponent,
} from './binExteriorFootprint.js'
import { resolveCornerRadiusMm } from './dev/roundedSquareProfileLoop.js'
import { unionManifoldPair } from './manifoldBox.js'

export const FLUSH_TOLERANCE_MM = 0.02

export const DETAILED_MISTAKEN_BODY_CONNECTION_REGION =
  'per-foot hiddenConnector neck (hiddenConnectorWidthMm)'

export function computeNominalBodyExteriorTargets(
  widthMm,
  depthMm,
  centerX = 0,
  centerZ = 0,
) {
  const halfW = widthMm / 2
  const halfD = depthMm / 2

  return {
    targetMinX: centerX - halfW,
    targetMaxX: centerX + halfW,
    targetMinZ: centerZ - halfD,
    targetMaxZ: centerZ + halfD,
    targetWidthMm: widthMm,
    targetDepthMm: depthMm,
    targetCenterX: centerX,
    targetCenterZ: centerZ,
  }
}

export function computeBodyExteriorTargets(bodyBounds) {
  return computeNominalBodyExteriorTargets(
    bodyBounds.maxX - bodyBounds.minX,
    bodyBounds.maxZ - bodyBounds.minZ,
    (bodyBounds.minX + bodyBounds.maxX) / 2,
    (bodyBounds.minZ + bodyBounds.maxZ) / 2,
  )
}

export function computePerSideInsets(upperBounds, bodyBounds) {
  return {
    leftInset: upperBounds.minX - bodyBounds.minX,
    rightInset: bodyBounds.maxX - upperBounds.maxX,
    frontInset: upperBounds.minZ - bodyBounds.minZ,
    backInset: bodyBounds.maxZ - upperBounds.maxZ,
  }
}

export function computeAsymmetricExtensions(upperBounds, bodyBounds) {
  const insets = computePerSideInsets(upperBounds, bodyBounds)
  return {
    extendLeft: Math.max(0, -insets.leftInset),
    extendRight: Math.max(0, -insets.rightInset),
    extendFront: Math.max(0, -insets.frontInset),
    extendBack: Math.max(0, -insets.backInset),
  }
}

/**
 * Short connection band above the approved visible foot.
 * Expands from the measured foot upper envelope to the measured body exterior.
 */
export function computeFlushBodyTransitionBounds({
  visibleTopY,
  bodyMinY,
  bodyUnionOverlapMm = GRIDFINITY_UNDERSIDE_PROFILE.bodyUnionOverlapMm,
  flushTransitionTopOverlapMm = GRIDFINITY_UNDERSIDE_PROFILE.flushTransitionTopOverlapMm,
  footUnionOverlapMm,
}) {
  const overlap =
    footUnionOverlapMm ??
    getPrototypeFootProfile().regionUnionOverlapMm

  const minY = visibleTopY - overlap
  const topOverlap = Math.min(flushTransitionTopOverlapMm, bodyUnionOverlapMm)
  const maxY = bodyMinY + topOverlap
  const heightMm = maxY - minY

  if (heightMm <= 0.01) {
    throw new Error(
      `Flush body transition height must be positive, got ${heightMm.toFixed(4)} mm (visibleTopY=${visibleTopY}, bodyMinY=${bodyMinY}).`,
    )
  }

  return {
    minY,
    maxY,
    heightMm,
    centerY: (minY + maxY) / 2,
  }
}

export function resolveBodyOuterCornerRadiusMm(widthMm, depthMm) {
  return resolveExteriorCornerRadiusMm(widthMm, depthMm)
}

export function computeUndersideCornerRadii({
  feetBounds,
  bodyBounds,
  bottomCornerRadiusMm = getPrototypeFootProfile().cornerRadiusMm,
  topCornerRadiusMm = PREVIEW_CORNER_RADIUS_MM,
  exteriorFootprintProfile,
}) {
  const targets = computeBodyExteriorTargets(bodyBounds)
  const profile = resolveExteriorFootprintProfile(exteriorFootprintProfile)
  const bottomWidthMm = feetBounds.maxX - feetBounds.minX
  const bottomDepthMm = feetBounds.maxZ - feetBounds.minZ
  const lowerFootOuterRadiusMm = resolveCornerRadiusMm(
    Math.min(bottomWidthMm, bottomDepthMm),
    bottomCornerRadiusMm,
  )
  const bodyOuterRadiusMm = resolveBodyOuterCornerRadiusMm(
    targets.targetWidthMm,
    targets.targetDepthMm,
  )
  const footprintMetrics = getExteriorFootprintMetrics({
    widthMm: targets.targetWidthMm,
    depthMm: targets.targetDepthMm,
    profile,
  })
  const wallThickness = estimateNominalCornerWallThicknessMm({
    widthMm: targets.targetWidthMm,
    depthMm: targets.targetDepthMm,
    profile,
  })

  return {
    lowerFootOuterRadiusMm,
    upperConnectionOuterRadiusMm: resolveSquircleExponent(profile) != null
      ? null
      : bodyOuterRadiusMm,
    bodyOuterRadiusMm: resolveSquircleExponent(profile) != null
      ? null
      : bodyOuterRadiusMm,
    nominalTopCornerRadiusMm: resolveCornerRadiusMm(
      Math.min(targets.targetWidthMm, targets.targetDepthMm),
      topCornerRadiusMm,
    ),
    exteriorFootprintProfile: profile,
    squircleExponent: footprintMetrics.squircleExponent,
    segmentsPerQuadrant: footprintMetrics.segmentsPerQuadrant,
    nominalCornerWallThicknessMm: wallThickness,
    upperConnectionWasRectangular: false,
    upperConnectionPreviouslyRectangular: true,
    bodyPreviouslyAxisAlignedBox: true,
  }
}

/**
 * Expanding loft from the foot upper envelope plus a body-matching collar at the
 * top so the join uses the exact production rounded-rectangle (or dev squircle)
 * footprint — same width/depth, corner radius, and segment count as the body.
 */
export function buildUndersideFlushBodyTransitionManifold(
  wasm,
  {
    bodyBounds,
    feetBounds,
    transitionBounds,
    exteriorFootprintProfile,
    segmentsPerQuadrant,
    widthMm,
    depthMm,
    collarHeightMm = FLUSH_BODY_COLLAR_HEIGHT_MM,
  },
) {
  const targets =
    widthMm != null && depthMm != null
      ? computeNominalBodyExteriorTargets(widthMm, depthMm)
      : computeBodyExteriorTargets(bodyBounds)
  const bottomWidthMm = feetBounds.maxX - feetBounds.minX
  const bottomDepthMm = feetBounds.maxZ - feetBounds.minZ
  const {
    targetWidthMm,
    targetDepthMm,
    targetCenterX,
    targetCenterZ,
  } = targets
  const bottomCenterX = (feetBounds.minX + feetBounds.maxX) / 2
  const bottomCenterZ = (feetBounds.minZ + feetBounds.maxZ) / 2
  const profile = resolveExteriorFootprintProfile(exteriorFootprintProfile)
  const bodyFootprint = getProductionExteriorFootprintSpec({
    widthMm: targetWidthMm,
    depthMm: targetDepthMm,
    profile,
    segmentsPerCorner: segmentsPerQuadrant,
  })

  const scaleTop = [
    bottomWidthMm > 0 ? targetWidthMm / bottomWidthMm : 1,
    bottomDepthMm > 0 ? targetDepthMm / bottomDepthMm : 1,
  ]

  const collarHeight = Math.min(
    collarHeightMm,
    transitionBounds.heightMm - 0.05,
  )
  const expandHeightMm = transitionBounds.heightMm - collarHeight

  const expandLoft = extrudeExteriorFootprintAlongY(wasm, {
    widthMm: bottomWidthMm,
    depthMm: bottomDepthMm,
    profile: EXTERIOR_FOOTPRINT_PROFILES.roundedRectangle,
    cornerRadiusMm: getPrototypeFootProfile().cornerRadiusMm,
    segmentsPerQuadrant,
    heightMm: expandHeightMm,
    yBase: transitionBounds.minY,
    scaleTop,
    loftDivisions: 32,
    centerX: bottomCenterX,
    centerZ: bottomCenterZ,
  })

  if (collarHeight <= 0.01) {
    return expandLoft
  }

  const bodyCollar = extrudeExteriorFootprintAlongY(wasm, {
    widthMm: targetWidthMm,
    depthMm: targetDepthMm,
    profile: bodyFootprint.profile,
    cornerRadiusMm: bodyFootprint.cornerRadiusMm,
    segmentsPerQuadrant: bodyFootprint.segmentsPerCorner,
    heightMm: collarHeight,
    yBase: transitionBounds.minY + expandHeightMm,
    centerX: targetCenterX,
    centerZ: targetCenterZ,
  })

  return unionManifoldPair(wasm, expandLoft, bodyCollar)
}

export function describeUndersideSideProfile({
  footProfile = getPrototypeFootProfile(),
  transitionBounds,
  bodyMinY,
  collarHeightMm = FLUSH_BODY_COLLAR_HEIGHT_MM,
  verticalLayout = null,
  legacyFootProfile = null,
  legacyTransitionBounds = null,
}) {
  const footStages = describePrototypeFootSideProfileStages(footProfile)
  const visibleFootHeightMm = computePrototypeVisibleHeightMm(footProfile)
  const transitionHeightMm = transitionBounds?.heightMm ?? null
  const undersideExteriorTopY = bodyMinY ?? null
  const totalUndersideExteriorHeightMm =
    undersideExteriorTopY != null ? undersideExteriorTopY : null

  const profileStages = [
    ...footStages,
    {
      id: 'flush-slope',
      kind: 'slope',
      heightMm: transitionHeightMm,
    },
    {
      id: 'flush-collar',
      kind: 'vertical',
      heightMm: collarHeightMm,
    },
  ]

  const profile = {
    footProfileStages: footStages,
    flushTransitionStages: profileStages.filter((stage) => stage.id.startsWith('flush')),
    profileStages,
    visibleFootHeightMm,
    flushTransitionHeightMm: transitionHeightMm,
    undersideExteriorTopY,
    totalUndersideExteriorHeightMm,
    verticalLayout,
  }
  let legacy = null
  if (legacyFootProfile) {
    const legacyFootStages = describePrototypeFootSideProfileStages(legacyFootProfile)
    const legacyVisibleFootHeightMm =
      computePrototypeVisibleHeightMm(legacyFootProfile)
    const legacyTransitionHeightMm = legacyTransitionBounds?.heightMm ?? null
    legacy = {
      footProfileStages: legacyFootStages,
      profileStages: [
        ...legacyFootStages,
        {
          id: 'flush-slope',
          kind: 'slope',
          heightMm: legacyTransitionHeightMm,
        },
        {
          id: 'flush-collar',
          kind: 'vertical',
          heightMm: 0.35,
        },
      ],
      visibleFootHeightMm: legacyVisibleFootHeightMm,
      flushTransitionHeightMm: legacyTransitionHeightMm,
      totalUndersideExteriorHeightMm: undersideExteriorTopY,
    }
  }

  return {
    ...profile,
    legacy,
  }
}

function boundsAtHeightSlice(mesh, yMin, yMax, numProp = 3) {
  const props = mesh.vertProperties
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  let count = 0

  for (let i = 0; i < props.length; i += numProp) {
    const y = props[i + 1]
    if (y < yMin || y > yMax) {
      continue
    }

    const x = props[i]
    const z = props[i + 2]
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
    count += 1
  }

  if (count === 0) {
    return null
  }

  return { minX, maxX, minZ, maxZ }
}

/**
 * Development cross-section footprints at the top of the connection band.
 */
export function measureUndersideConnectionCrossSections(
  mesh,
  transitionBounds,
  bodyBounds,
) {
  const collarHeightMm = Math.min(
    FLUSH_BODY_COLLAR_HEIGHT_MM,
    transitionBounds.heightMm - 0.05,
  )
  const joinSlice = boundsAtHeightSlice(
    mesh,
    transitionBounds.maxY - collarHeightMm - 0.02,
    transitionBounds.maxY - 0.01,
  )
  const slopeTopSlice = boundsAtHeightSlice(
    mesh,
    transitionBounds.minY - 0.02,
    transitionBounds.minY + 0.12,
  )
  const midSlice = boundsAtHeightSlice(
    mesh,
    transitionBounds.minY + 0.02,
    transitionBounds.minY + (transitionBounds.maxY - transitionBounds.minY) * 0.5,
  )

  return {
    frontCenter: joinSlice
      ? {
          minX: joinSlice.minX,
          maxX: joinSlice.maxX,
          insetLeft: joinSlice.minX - bodyBounds.minX,
          insetRight: bodyBounds.maxX - joinSlice.maxX,
        }
      : null,
    sideCenter: joinSlice
      ? {
          minZ: joinSlice.minZ,
          maxZ: joinSlice.maxZ,
          insetFront: joinSlice.minZ - bodyBounds.minZ,
          insetBack: bodyBounds.maxZ - joinSlice.maxZ,
        }
      : null,
    joinSlice,
    slopeTopSlice,
    midSlice,
    outerCornerSample: joinSlice
      ? {
          topRight: { x: joinSlice.maxX, z: joinSlice.maxZ },
          bodyTopRight: { x: bodyBounds.maxX, z: bodyBounds.maxZ },
        }
      : null,
  }
}

export function measureUndersideFlushDiagnostics({
  bodyBounds,
  feetBounds,
  flushBounds,
  connectorBounds,
  visibleUpperWidthMm,
  exteriorFootprintProfile,
  crossSectionInsets = null,
  toleranceMm = FLUSH_TOLERANCE_MM,
}) {
  const targets = computeBodyExteriorTargets(bodyBounds)
  const perSideInsets = computePerSideInsets(flushBounds, bodyBounds)
  const connectorInsets = computePerSideInsets(connectorBounds, bodyBounds)
  const extensions = computeAsymmetricExtensions(flushBounds, bodyBounds)

  const previousTransitionWidthMm =
    visibleUpperWidthMm ?? feetBounds.maxX - feetBounds.minX
  const previousTransitionDepthMm =
    visibleUpperWidthMm ?? feetBounds.maxZ - feetBounds.minZ

  const flushWidthMatch =
    Math.abs(flushBounds.minX - bodyBounds.minX) <= toleranceMm &&
    Math.abs(flushBounds.maxX - bodyBounds.maxX) <= toleranceMm
  const flushDepthMatch =
    Math.abs(flushBounds.minZ - bodyBounds.minZ) <= toleranceMm &&
    Math.abs(flushBounds.maxZ - bodyBounds.maxZ) <= toleranceMm

  const topConnectionWidthGePrevious =
    targets.targetWidthMm + toleranceMm >= previousTransitionWidthMm
  const topConnectionDepthGePrevious =
    targets.targetDepthMm + toleranceMm >= previousTransitionDepthMm

  const joinSliceInsets = crossSectionInsets?.joinSlice
    ? computePerSideInsets(crossSectionInsets.joinSlice, bodyBounds)
    : null

  const joinSliceFlush =
    joinSliceInsets == null ||
    (Math.abs(joinSliceInsets.leftInset) <= toleranceMm &&
      Math.abs(joinSliceInsets.rightInset) <= toleranceMm &&
      Math.abs(joinSliceInsets.frontInset) <= toleranceMm &&
      Math.abs(joinSliceInsets.backInset) <= toleranceMm)

  const flushOk =
    flushWidthMatch &&
    flushDepthMatch &&
    topConnectionWidthGePrevious &&
    topConnectionDepthGePrevious &&
    perSideInsets.leftInset >= -toleranceMm &&
    perSideInsets.rightInset >= -toleranceMm &&
    perSideInsets.frontInset >= -toleranceMm &&
    perSideInsets.backInset >= -toleranceMm &&
    joinSliceFlush

  return {
    mistakenRegion: DETAILED_MISTAKEN_BODY_CONNECTION_REGION,
    bodyBounds: { ...bodyBounds },
    feetUpperBounds: { ...feetBounds },
    upperConnectionBounds: { ...flushBounds },
    connectorBounds: { ...connectorBounds },
    cornerRadii: computeUndersideCornerRadii({
      feetBounds,
      bodyBounds,
      exteriorFootprintProfile,
    }),
    ...targets,
    feetUpperWidthMm: feetBounds.maxX - feetBounds.minX,
    feetUpperDepthMm: feetBounds.maxZ - feetBounds.minZ,
    flushTransitionWidthMm: flushBounds.maxX - flushBounds.minX,
    flushTransitionDepthMm: flushBounds.maxZ - flushBounds.minZ,
    visibleUpperWidthMm: visibleUpperWidthMm ?? null,
    previousTransitionWidthMm,
    previousTransitionDepthMm,
    topConnectionWidthGePrevious,
    topConnectionDepthGePrevious,
    perSideInsets,
    joinSlicePerSideInsets: joinSliceInsets,
    connectorPerSideInsets: connectorInsets,
    asymmetricExtensions: extensions,
    bodyOuterWidthMm: targets.targetWidthMm,
    bodyOuterDepthMm: targets.targetDepthMm,
    bodyOuterCornerRadiusMm: resolveBodyOuterCornerRadiusMm(
      targets.targetWidthMm,
      targets.targetDepthMm,
    ),
    upperConnectionWidthMm: flushBounds.maxX - flushBounds.minX,
    upperConnectionDepthMm: flushBounds.maxZ - flushBounds.minZ,
    upperConnectionCornerRadiusMm: resolveSquircleExponent(
      resolveExteriorFootprintProfile(exteriorFootprintProfile),
    ) != null
      ? null
      : resolveBodyOuterCornerRadiusMm(
          flushBounds.maxX - flushBounds.minX,
          flushBounds.maxZ - flushBounds.minZ,
        ),
    flushToleranceMm: toleranceMm,
    flushOk,
    connectorFootprintMatchesBody:
      Math.abs(connectorBounds.minX - bodyBounds.minX) <= toleranceMm &&
      Math.abs(connectorBounds.maxX - bodyBounds.maxX) <= toleranceMm &&
      Math.abs(connectorBounds.minZ - bodyBounds.minZ) <= toleranceMm &&
      Math.abs(connectorBounds.maxZ - bodyBounds.maxZ) <= toleranceMm,
  }
}

export function assertUndersideFlushDiagnostics(flushDiagnostics, context = 'detailed underside') {
  if (flushDiagnostics.flushOk) {
    return
  }

  throw new Error(
    `${context}: upper connection is not flush with the bin body exterior. ${JSON.stringify(flushDiagnostics)}`,
  )
}
