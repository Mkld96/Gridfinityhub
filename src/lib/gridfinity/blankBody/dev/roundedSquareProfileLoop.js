/**
 * Closed CCW rounded-square loop in the XZ plane (Y-up after extrusion).
 * Each 90° corner uses {@link segmentsPerCorner} arc subdivisions.
 */

export function resolveCornerRadiusMm(widthMm, cornerRadiusMm) {
  const half = widthMm / 2
  return Math.min(cornerRadiusMm, Math.max(0.05, half - 0.05))
}

export function countRoundedSquareLoopVertices(segmentsPerCorner) {
  return 4 * segmentsPerCorner
}

/**
 * Closed CCW rounded-rectangle loop in the XZ plane (Y-up after extrusion).
 * When widthMm === depthMm this matches {@link buildRoundedSquareLoopXZ}.
 */
export function buildRoundedRectangleLoopXZ(
  widthMm,
  depthMm,
  cornerRadiusMm,
  segmentsPerCorner,
) {
  const halfW = widthMm / 2
  const halfD = depthMm / 2
  const radius = Math.min(
    cornerRadiusMm,
    Math.max(0.05, halfW - 0.05),
    Math.max(0.05, halfD - 0.05),
  )
  const segments = Math.max(6, segmentsPerCorner)

  const corners = [
    { cx: halfW - radius, cz: -halfD + radius, a0: -Math.PI / 2, a1: 0 },
    { cx: halfW - radius, cz: halfD - radius, a0: 0, a1: Math.PI / 2 },
    { cx: -halfW + radius, cz: halfD - radius, a0: Math.PI / 2, a1: Math.PI },
    {
      cx: -halfW + radius,
      cz: -halfD + radius,
      a0: Math.PI,
      a1: (3 * Math.PI) / 2,
    },
  ]

  const points = []
  for (const corner of corners) {
    for (let i = 0; i < segments; i += 1) {
      const t = i / segments
      const angle = corner.a0 + t * (corner.a1 - corner.a0)
      points.push([
        corner.cx + radius * Math.cos(angle),
        corner.cz + radius * Math.sin(angle),
      ])
    }
  }

  return points
}

/**
 * @returns {[number, number][]} CCW vertices (x, z), not repeating the first point.
 */
export function buildRoundedSquareLoopXZ(
  widthMm,
  cornerRadiusMm,
  segmentsPerCorner,
) {
  return buildRoundedRectangleLoopXZ(
    widthMm,
    widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  )
}

export function scaleCornerRadiusForWidth(
  baseCornerRadiusMm,
  widthMm,
  referenceWidthMm,
) {
  if (referenceWidthMm <= 0) {
    return resolveCornerRadiusMm(widthMm, baseCornerRadiusMm)
  }
  return resolveCornerRadiusMm(
    widthMm,
    baseCornerRadiusMm * (widthMm / referenceWidthMm),
  )
}
