import Module from 'manifold-3d'
import { GRIDFINITY_UNIT_MM } from '../../recommendGridSize.js'
import { getManifoldBounds } from '../manifoldMeshBounds.js'
import { summarizeManifoldMesh } from '../meshMeshSummary.js'
import { createPrototypeRoundedGridfinityFoot } from './createPrototypeRoundedGridfinityFoot.js'
import { formatWidthSequence } from './prototypeFootProfile.js'
import {
  getPrototypeFootCellCenters,
  validatePrototypeFootGrid,
} from './prototypeFootGridLayout.js'

let wasmPromise = null

async function getManifoldWasmForDev() {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const wasm = await Module()
      wasm.setup()
      return wasm
    })()
  }
  return wasmPromise
}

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

/**
 * One approved foot Manifold per grid cell (no hidden connector, not unioned).
 */
export async function buildIsolatedPrototypeFootGrid({
  gridX,
  gridY,
  gridUnitMm = GRIDFINITY_UNIT_MM,
  includeNeck = false,
} = {}) {
  const wasm = await getManifoldWasmForDev()
  const centers = getPrototypeFootCellCenters(gridX, gridY, gridUnitMm)

  const feet = centers.map(({ column, row, centerX, centerZ }) => {
    const build = createPrototypeRoundedGridfinityFoot(wasm, {
      centerX,
      centerZ,
      gridUnitMm,
      connectionMinY: includeNeck ? 6.5 : null,
      includeNeck,
    })

    const mesh = build.manifold.getMesh()
    const summary = summarizeManifoldMesh(mesh)
    const bounds = getManifoldBounds(build.manifold)
    const connectedComponentCount = countManifoldComponents(build.manifold)

    return {
      column,
      row,
      centerX,
      centerZ,
      manifold: build.manifold,
      mesh,
      meta: build.meta,
      summary,
      bounds,
      connectedComponentCount,
    }
  })

  const validation = validatePrototypeFootGrid(feet, gridX, gridY, gridUnitMm)

  const referenceMeta = feet[0]?.meta
  const totalTriangles = feet.reduce(
    (sum, foot) => sum + foot.summary.triangleCount,
    0,
  )

  console.info('[Gridfinity foot prototype grid]', validation)
  if (referenceMeta?.visibleWidthSequence) {
    console.info('[Gridfinity foot prototype grid widths]', {
      visible: formatWidthSequence(referenceMeta.visibleWidthSequence),
      perCell: true,
    })
  }

  const infoPanel = {
    layoutKey: `${gridX}x${gridY}`,
    gridX,
    gridY,
    pitchMm: gridUnitMm,
    expectedFootCount: validation.expectedFootCount,
    generatedFootCount: validation.generatedFootCount,
    minNeighborGapMm: validation.minNeighborGapMm,
    anyFootCrossesCellBoundary: validation.anyFootCrossesCellBoundary,
    footSummaries: validation.footSummaries,
    neighborGaps: validation.neighborGaps,
    segmentsPerCorner: referenceMeta?.segmentsPerCorner,
    verticesPerLoop: referenceMeta?.verticesPerLoop,
    visibleWidthSequence: referenceMeta?.visibleWidthSequence,
    cornerRadiusByLevel: referenceMeta?.cornerMetricsByLevel
      ? {
          bottomPad: referenceMeta.cornerMetricsByLevel.bottomPad.cornerRadiusMm,
          step: referenceMeta.cornerMetricsByLevel.step.cornerRadiusMm,
          visibleUpper:
            referenceMeta.cornerMetricsByLevel.visibleUpper.cornerRadiusMm,
        }
      : null,
    totalTriangleCount: totalTriangles,
    sceneComponentCount: feet.length,
    includeNeck,
  }

  return {
    wasm,
    feet,
    validation,
    infoPanel,
  }
}

export function computePrototypeCameraForGrid(gridX, gridY, pitchMm = 42) {
  const spanX = gridX * pitchMm
  const spanZ = gridY * pitchMm
  const span = Math.max(spanX, spanZ, pitchMm)
  const distance = span * 1.25 + 48
  const height = distance * 0.62

  return {
    position: [distance, height, distance],
    target: [0, 2, 0],
    fov: 45,
    gridHelperSize: Math.max(120, span + 60),
    gridDivisions: Math.max(24, Math.round(span / 6)),
  }
}
