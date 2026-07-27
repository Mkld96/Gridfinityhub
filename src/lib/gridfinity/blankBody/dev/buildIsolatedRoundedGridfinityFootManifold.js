import Module from 'manifold-3d'
import { GRIDFINITY_UNIT_MM } from '../../recommendGridSize.js'
import { createPrototypeRoundedGridfinityFoot } from './createPrototypeRoundedGridfinityFoot.js'
import {
  formatWidthSequence,
} from './prototypeFootProfile.js'
import { summarizeManifoldMesh } from '../meshMeshSummary.js'

let wasmPromise = null

export async function getManifoldWasmForDev() {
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
 * Isolated 1×1 rounded-square foot (Manifold). Not used by the production blank body.
 */
export async function buildIsolatedRoundedGridfinityFootManifold({
  gridUnitMm = GRIDFINITY_UNIT_MM,
  connectionMinY = 6.5,
  includeNeck = true,
} = {}) {
  const wasm = await getManifoldWasmForDev()

  const build = createPrototypeRoundedGridfinityFoot(wasm, {
    centerX: 0,
    centerZ: 0,
    gridUnitMm,
    connectionMinY,
    includeNeck,
  })

  const mesh = build.manifold.getMesh()
  const summary = summarizeManifoldMesh(mesh)
  const connectedComponentCount = countManifoldComponents(build.manifold)

  const visibleSequence = build.meta.visibleWidthSequence
  const cornerMetrics = build.meta.cornerMetricsByLevel
  console.info('[Gridfinity foot prototype widths bottom → top]', {
    visible: formatWidthSequence(visibleSequence),
    hiddenConnectorMm: build.meta.hiddenConnectorWidthMm,
    visibleHeightMm: build.meta.visibleHeightMm,
  })
  console.info('[Gridfinity foot prototype corners]', {
    segmentsPerCorner: build.meta.segmentsPerCorner,
    verticesPerLoop: build.meta.verticesPerLoop,
    cornerRadiusByLevel: {
      bottomPad: cornerMetrics.bottomPad.cornerRadiusMm,
      step: cornerMetrics.step.cornerRadiusMm,
      visibleUpper: cornerMetrics.visibleUpper.cornerRadiusMm,
      hiddenConnector: cornerMetrics.hiddenConnector.cornerRadiusMm,
    },
  })

  const infoPanel = {
    bottomPadWidthMm: build.meta.bottomPadWidthMm,
    upperConnectionWidthMm: build.meta.visibleUpperWidthMm,
    hiddenConnectorWidthMm: build.meta.hiddenConnectorWidthMm,
    visibleWidthSequence: visibleSequence,
    totalHeightMm: build.meta.totalHeightMm,
    visibleHeightMm: build.meta.visibleHeightMm,
    segmentsPerCorner: build.meta.segmentsPerCorner,
    verticesPerLoop: build.meta.verticesPerLoop,
    cornerRadiusByLevel: {
      bottomPad: cornerMetrics.bottomPad.cornerRadiusMm,
      step: cornerMetrics.step.cornerRadiusMm,
      visibleUpper: cornerMetrics.visibleUpper.cornerRadiusMm,
      hiddenConnector: cornerMetrics.hiddenConnector.cornerRadiusMm,
    },
    triangleCount: summary.triangleCount,
    connectedComponentCount,
    boundaryEdgeCount: summary.boundaryEdgeCount,
    nonManifoldEdgeCount: summary.nonManifoldEdgeCount,
    gridUnitMm: build.meta.gridUnitMm,
    extendsOutsideCell: build.meta.extendsOutsideCell,
  }

  return {
    wasm,
    manifold: build.manifold,
    mesh,
    meta: build.meta,
    summary,
    connectedComponentCount,
    infoPanel,
  }
}
