import {
  buildRoundedSquareLoopXZ,
  countRoundedSquareLoopVertices,
  resolveCornerRadiusMm,
  scaleCornerRadiusForWidth,
} from './roundedSquareProfileLoop.js'

/**
 * Rounded-square CrossSection with explicit quarter-circle corners (XZ footprint).
 */
export function createRoundedSquareCrossSection(
  wasm,
  {
    widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  },
) {
  const { CrossSection } = wasm
  const loopXZ = buildRoundedSquareLoopXZ(
    widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  )
  const loopXY = loopXZ.map(([x, z]) => [x, z])

  return CrossSection.ofPolygons([loopXY])
}

export function getRoundedSquareProfileMetrics(
  widthMm,
  cornerRadiusMm,
  segmentsPerCorner,
) {
  return {
    widthMm,
    cornerRadiusMm: resolveCornerRadiusMm(widthMm, cornerRadiusMm),
    segmentsPerCorner,
    verticesPerLoop: countRoundedSquareLoopVertices(segmentsPerCorner),
  }
}

export { scaleCornerRadiusForWidth }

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
  const crossSection = createRoundedSquareCrossSection(wasm, {
    widthMm,
    cornerRadiusMm,
    segmentsPerCorner,
  })

  const scale =
    typeof scaleTop === 'number' ? [scaleTop, scaleTop] : [scaleTop.x, scaleTop.y]

  let solid = crossSection.extrude(
    heightMm,
    loftDivisions,
    0,
    scale,
    false,
  )
  // CrossSection.extrude runs along +Z; +90° X maps +Z → +Y (Manifold docs).
  solid = solid.rotate([90, 0, 0])

  if (yBase !== 0) {
    solid = solid.translate([0, yBase, 0])
  }

  crossSection.delete?.()
  return solid
}
