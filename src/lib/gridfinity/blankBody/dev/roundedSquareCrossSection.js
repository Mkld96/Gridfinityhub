import {
  buildRoundedRectangleLoopXZ,
  countRoundedSquareLoopVertices,
  resolveCornerRadiusMm,
  scaleCornerRadiusForWidth,
} from './roundedSquareProfileLoop.js'

/**
 * Rounded footprint CrossSection (square or rectangle) in the XZ plane.
 */
export function createRoundedFootprintCrossSection(
  wasm,
  {
    widthMm,
    depthMm = widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  },
) {
  const { CrossSection } = wasm
  const loopXZ = buildRoundedRectangleLoopXZ(
    widthMm,
    depthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  )
  const loopXY = loopXZ.map(([x, z]) => [x, z])

  return CrossSection.ofPolygons([loopXY])
}

export function createRoundedSquareCrossSection(
  wasm,
  {
    widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  },
) {
  return createRoundedFootprintCrossSection(wasm, {
    widthMm,
    depthMm: widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  })
}

export function getRoundedFootprintProfileMetrics(
  widthMm,
  depthMm,
  cornerRadiusMm,
  segmentsPerCorner,
) {
  return {
    widthMm,
    depthMm,
    cornerRadiusMm: resolveCornerRadiusMm(
      Math.min(widthMm, depthMm),
      cornerRadiusMm,
    ),
    segmentsPerCorner,
    verticesPerLoop: countRoundedSquareLoopVertices(segmentsPerCorner),
  }
}

export function getRoundedSquareProfileMetrics(
  widthMm,
  cornerRadiusMm,
  segmentsPerCorner,
) {
  return getRoundedFootprintProfileMetrics(
    widthMm,
    widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  )
}

export { scaleCornerRadiusForWidth }

/**
 * Extrude a rounded footprint (square or rectangle) along +Y.
 */
export function extrudeRoundedFootprintAlongY(
  wasm,
  {
    widthMm,
    depthMm = widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
    heightMm,
    yBase = 0,
    scaleTop = 1,
    loftDivisions = 0,
    centerX = 0,
    centerZ = 0,
  },
) {
  const crossSection = createRoundedFootprintCrossSection(wasm, {
    widthMm,
    depthMm,
    cornerRadiusMm,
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

/**
 * Extrude a rounded-square profile along +Y (base at y=0).
 */
export function extrudeRoundedSquareAlongY(
  wasm,
  {
    widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
    heightMm,
    yBase = 0,
    scaleTop = 1,
    loftDivisions = 0,
  },
) {
  return extrudeRoundedFootprintAlongY(wasm, {
    widthMm,
    depthMm: widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
    heightMm,
    yBase,
    scaleTop,
    loftDivisions,
  })
}
