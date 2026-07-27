import { GRIDFINITY_UNIT_MM } from '../../recommendGridSize.js'

/**
 * Foot center for zero-based column/row on a 42 mm pitch, group centered at origin.
 *
 * centerX = (column - (gridX - 1) / 2) * pitch
 * centerZ = (row - (gridY - 1) / 2) * pitch
 */
export function getPrototypeFootCellCenters(
  gridX,
  gridY,
  pitchMm = GRIDFINITY_UNIT_MM,
) {
  const centers = []

  for (let row = 0; row < gridY; row += 1) {
    for (let column = 0; column < gridX; column += 1) {
      centers.push({
        column,
        row,
        centerX: (column - (gridX - 1) / 2) * pitchMm,
        centerZ: (row - (gridY - 1) / 2) * pitchMm,
      })
    }
  }

  return centers
}

function cellBoundsForCenter(centerX, centerZ, pitchMm) {
  const half = pitchMm / 2
  return {
    minX: centerX - half,
    maxX: centerX + half,
    minZ: centerZ - half,
    maxZ: centerZ + half,
  }
}

function footCrossesCell(bounds, cell, epsilon = 0.02) {
  return (
    bounds.minX < cell.minX - epsilon ||
    bounds.maxX > cell.maxX + epsilon ||
    bounds.minZ < cell.minZ - epsilon ||
    bounds.maxZ > cell.maxZ + epsilon
  )
}

function gapAlongAxis(aMax, bMin) {
  return Math.max(0, bMin - aMax)
}

function nearestNeighborGapXZ(a, b) {
  if (a.row === b.row && a.column !== b.column) {
    return a.centerX <= b.centerX
      ? gapAlongAxis(a.bounds.maxX, b.bounds.minX)
      : gapAlongAxis(b.bounds.maxX, a.bounds.minX)
  }

  if (a.column === b.column && a.row !== b.row) {
    return a.centerZ <= b.centerZ
      ? gapAlongAxis(a.bounds.maxZ, b.bounds.minZ)
      : gapAlongAxis(b.bounds.maxZ, a.bounds.minZ)
  }

  return null
}

/**
 * @param {Array<{ column, row, centerX, centerZ, bounds, meta }>} feet
 */
export function validatePrototypeFootGrid(
  feet,
  gridX,
  gridY,
  pitchMm = GRIDFINITY_UNIT_MM,
) {
  const expectedFootCount = gridX * gridY
  const generatedFootCount = feet.length

  const footSummaries = feet.map((foot) => {
    const cell = cellBoundsForCenter(foot.centerX, foot.centerZ, pitchMm)
    const crossesCellBoundary =
      foot.meta?.extendsOutsideCell ??
      footCrossesCell(foot.bounds, cell)

    return {
      column: foot.column,
      row: foot.row,
      centerX: foot.centerX,
      centerZ: foot.centerZ,
      bounds: foot.bounds,
      crossesCellBoundary,
    }
  })

  const neighborGaps = []
  let minNeighborGapMm = Infinity

  for (let i = 0; i < feet.length; i += 1) {
    for (let j = i + 1; j < feet.length; j += 1) {
      const a = feet[i]
      const b = feet[j]
      const colDelta = Math.abs(a.column - b.column)
      const rowDelta = Math.abs(a.row - b.row)

      if (colDelta + rowDelta !== 1) {
        continue
      }

      const gap = nearestNeighborGapXZ(a, b)
      if (gap == null) {
        continue
      }

      neighborGaps.push({
        footA: { column: a.column, row: a.row },
        footB: { column: b.column, row: b.row },
        gapMm: gap,
      })

      if (gap < minNeighborGapMm) {
        minNeighborGapMm = gap
      }
    }
  }

  if (!Number.isFinite(minNeighborGapMm)) {
    minNeighborGapMm = null
  }

  return {
    gridX,
    gridY,
    pitchMm,
    expectedFootCount,
    generatedFootCount,
    countMatches: generatedFootCount === expectedFootCount,
    footSummaries,
    neighborGaps,
    minNeighborGapMm,
    anyFootCrossesCellBoundary: footSummaries.some((f) => f.crossesCellBoundary),
    centerSpacingMm: pitchMm,
  }
}

export const PROTOTYPE_FOOT_LAYOUT_PRESETS = [
  { id: '1x1', label: '1×1', gridX: 1, gridY: 1 },
  { id: '2x2', label: '2×2', gridX: 2, gridY: 2 },
  { id: '3x2', label: '3×2', gridX: 3, gridY: 2 },
]
