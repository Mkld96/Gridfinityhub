import { PREVIEW_CORNER_RADIUS_MM, PREVIEW_WALL_THICKNESS_MM } from '../previewBinLayout.js'
import {
  buildRoundedRectangleLoopXZ,
  resolveCornerRadiusMm,
} from './dev/roundedSquareProfileLoop.js'

/**
 * Production exterior footprint for the bin body, upper underside connection,
 * and (later) the lip. Dev-only squircle profiles remain available via override.
 */
export const EXTERIOR_FOOTPRINT_PROFILES = {
  roundedRectangle: 'rounded-rectangle',
  squircleN4: 'squircle-n4',
  squircleN5: 'squircle-n5',
}

export const DEFAULT_EXTERIOR_FOOTPRINT_PROFILE =
  EXTERIOR_FOOTPRINT_PROFILES.roundedRectangle

/** Arc segments per 90° corner (32 vertices on a square loop). */
export const EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT = 12

/** @deprecated Use {@link EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT}. */
export const EXTERIOR_FOOTPRINT_SEGMENTS_PER_QUADRANT =
  EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT

/**
 * Short band extruded at the body footprint atop the expanding flush loft so the
 * join matches the body rounded rectangle exactly (corner radius + segments).
 */
export const FLUSH_BODY_COLLAR_HEIGHT_MM = 0.25

/** @deprecated Use {@link FLUSH_BODY_COLLAR_HEIGHT_MM}. */
export const SQUIRCLE_FLUSH_COLLAR_HEIGHT_MM = FLUSH_BODY_COLLAR_HEIGHT_MM

export function resolveExteriorFootprintProfile(override) {
  if (
    override === EXTERIOR_FOOTPRINT_PROFILES.roundedRectangle ||
    override === EXTERIOR_FOOTPRINT_PROFILES.squircleN4 ||
    override === EXTERIOR_FOOTPRINT_PROFILES.squircleN5
  ) {
    return override
  }

  return DEFAULT_EXTERIOR_FOOTPRINT_PROFILE
}

export function resolveSquircleExponent(profile) {
  if (profile === EXTERIOR_FOOTPRINT_PROFILES.squircleN5) {
    return 5
  }

  if (profile === EXTERIOR_FOOTPRINT_PROFILES.squircleN4) {
    return 4
  }

  return null
}

export function resolveExteriorCornerRadiusMm(widthMm, depthMm) {
  return resolveCornerRadiusMm(
    Math.min(widthMm, depthMm),
    PREVIEW_CORNER_RADIUS_MM,
  )
}

/**
 * Shared outer rounded-rectangle definition (reusable by body, underside, lip).
 */
export function getProductionExteriorFootprintSpec({
  widthMm,
  depthMm = widthMm,
  profile = DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  cornerRadiusMm = resolveExteriorCornerRadiusMm(widthMm, depthMm),
  segmentsPerCorner = EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT,
}) {
  const resolvedProfile = resolveExteriorFootprintProfile(profile)
  const exponent = resolveSquircleExponent(resolvedProfile)

  return {
    profile: resolvedProfile,
    widthMm,
    depthMm,
    cornerRadiusMm,
    segmentsPerCorner: Math.max(8, Math.round(segmentsPerCorner)),
    squircleExponent: exponent,
    verticesPerLoop: Math.max(8, Math.round(segmentsPerCorner)) * 4,
  }
}

export function countExteriorFootprintVertices(
  profile = DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  segmentsPerQuadrant = EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT,
) {
  return Math.max(8, Math.round(segmentsPerQuadrant)) * 4
}

/**
 * Closed CCW superellipse loop in XZ (dev override only).
 */
export function buildSuperellipseLoopXZ(
  widthMm,
  depthMm,
  exponent,
  segmentsPerQuadrant = EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT,
) {
  const a = widthMm / 2
  const b = depthMm / 2
  const n = Math.max(2.01, exponent)
  const segments = Math.max(8, Math.round(segmentsPerQuadrant))
  const total = segments * 4
  const power = 2 / n
  const points = []

  for (let i = 0; i < total; i += 1) {
    const theta = (2 * Math.PI * i) / total
    const cos = Math.cos(theta)
    const sin = Math.sin(theta)
    const x = a * Math.sign(cos) * Math.pow(Math.abs(cos), power)
    const z = b * Math.sign(sin) * Math.pow(Math.abs(sin), power)
    points.push([x, z])
  }

  return points
}

/**
 * Shared exterior footprint loop used by the bin body and upper underside connection.
 */
export function buildExteriorFootprintLoopXZ({
  widthMm,
  depthMm,
  profile = DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  cornerRadiusMm = resolveExteriorCornerRadiusMm(widthMm, depthMm),
  segmentsPerQuadrant = EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT,
  segmentsPerCorner = segmentsPerQuadrant,
}) {
  const exponent = resolveSquircleExponent(profile)

  if (exponent != null) {
    return buildSuperellipseLoopXZ(
      widthMm,
      depthMm,
      exponent,
      segmentsPerQuadrant,
    )
  }

  return buildRoundedRectangleLoopXZ(
    widthMm,
    depthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  )
}

export function getExteriorFootprintMetrics({
  widthMm,
  depthMm,
  profile = DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  segmentsPerQuadrant = EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT,
}) {
  const spec = getProductionExteriorFootprintSpec({
    widthMm,
    depthMm,
    profile,
    segmentsPerCorner: segmentsPerQuadrant,
  })

  return {
    profile: spec.profile,
    widthMm,
    depthMm,
    squircleExponent: spec.squircleExponent,
    segmentsPerQuadrant: spec.segmentsPerCorner,
    verticesPerLoop: spec.verticesPerLoop,
    cornerRadiusMm: spec.cornerRadiusMm,
  }
}

export function estimateNominalCornerWallThicknessMm({
  widthMm,
  depthMm,
  profile = DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  wallThicknessMm = PREVIEW_WALL_THICKNESS_MM,
}) {
  const halfW = widthMm / 2
  const halfD = depthMm / 2
  const innerHalfW = halfW - wallThicknessMm
  const innerHalfD = halfD - wallThicknessMm
  const exponent = resolveSquircleExponent(profile)
  let x
  let z

  if (exponent != null) {
    const theta = Math.PI / 4
    x = halfW * Math.pow(Math.cos(theta), 2 / exponent)
    z = halfD * Math.pow(Math.sin(theta), 2 / exponent)
  } else {
    const radius = resolveExteriorCornerRadiusMm(widthMm, depthMm)
    x = halfW - radius + radius * Math.SQRT1_2
    z = halfD - radius + radius * Math.SQRT1_2
  }

  const clearanceX = x - innerHalfW
  const clearanceZ = z - innerHalfD

  return {
    flatSideWallMm: wallThicknessMm,
    cornerBisectorClearanceMm: Math.min(clearanceX, clearanceZ),
    cornerExteriorPoint: { x, z },
    innerProxyHalfExtents: { x: innerHalfW, z: innerHalfD },
  }
}

export function createExteriorFootprintCrossSection(
  wasm,
  {
    widthMm,
    depthMm = widthMm,
    profile = DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
    cornerRadiusMm = resolveExteriorCornerRadiusMm(widthMm, depthMm),
    segmentsPerQuadrant = EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT,
    segmentsPerCorner = segmentsPerQuadrant,
  },
) {
  const { CrossSection } = wasm
  const loopXZ = buildExteriorFootprintLoopXZ({
    widthMm,
    depthMm,
    profile,
    cornerRadiusMm,
    segmentsPerQuadrant,
    segmentsPerCorner,
  })

  return CrossSection.ofPolygons([loopXZ.map(([x, z]) => [x, z])])
}

export function extrudeExteriorFootprintAlongY(
  wasm,
  {
    widthMm,
    depthMm = widthMm,
    profile = DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
    cornerRadiusMm = resolveExteriorCornerRadiusMm(widthMm, depthMm),
    segmentsPerQuadrant = EXTERIOR_CORNER_SEGMENTS_PER_QUADRANT,
    segmentsPerCorner = segmentsPerQuadrant,
    heightMm,
    yBase = 0,
    scaleTop = 1,
    loftDivisions = 0,
    centerX = 0,
    centerZ = 0,
  },
) {
  const crossSection = createExteriorFootprintCrossSection(wasm, {
    widthMm,
    depthMm,
    profile,
    cornerRadiusMm,
    segmentsPerQuadrant,
    segmentsPerCorner,
  })

  const scale =
    typeof scaleTop === 'number'
      ? [scaleTop, scaleTop]
      : [scaleTop.x ?? scaleTop[0], scaleTop.y ?? scaleTop[1]]

  let solid = crossSection.extrude(
    heightMm,
    loftDivisions,
    0,
    scale,
    false,
  )
  solid = solid.rotate([-90, 0, 0])

  if (centerX !== 0 || yBase !== 0 || centerZ !== 0) {
    solid = solid.translate([centerX, yBase, centerZ])
  }

  crossSection.delete?.()
  return solid
}
