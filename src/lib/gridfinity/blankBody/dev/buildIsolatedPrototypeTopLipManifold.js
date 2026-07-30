import { createPrototypeGridfinityTopLip } from './createPrototypeGridfinityTopLip.js'
import { buildLipDiagnosticsInfo } from './prototypeLipProfile.js'
import { summarizeManifoldMesh } from '../meshMeshSummary.js'
import { getManifoldWasmForDev } from './buildPrototypeFullBinPreview.js'
import {
  appendOrientationDiagnostics,
  computePrototypeOrientationDiagnostics,
} from './prototypeOrientationDiagnostics.js'
import {
  copyManifoldMeshToPlain,
  deleteManifold,
  trackManifoldCreated,
} from './prototypeManifoldLifetime.js'
import {
  countManifoldComponentsSafe,
  describeTopologyFailure,
  inspectManifoldComponents,
  inferComponentBuilderPart,
  logComponentInspection,
  snapshotConstructionStage,
} from './prototypeLipTopologyDiagnostics.js'

function buildInfoPanelFromLip(build, summary, connectedComponentCount, validation, previewMode) {
  return buildLipDiagnosticsInfo(build.meta, summary, connectedComponentCount, {
    previewMode,
    gridSize: '1×1',
    validation,
  })
}

export async function buildIsolatedPrototypeTopLipManifold({
  presetId = 'default',
} = {}) {
  const wasm = await getManifoldWasmForDev()
  const build = createPrototypeGridfinityTopLip(wasm, presetId)

  if (presetId === 'none' || !build.manifold) {
    const validation = {
      presetId: 'none',
      hasGeometry: false,
      connectedComponentCount: 0,
      boundaryEdgeCount: 0,
      nonManifoldEdgeCount: 0,
      topologyOk: true,
    }

    const infoPanel = appendOrientationDiagnostics(
      buildInfoPanelFromLip(build, null, 0, validation, 'lip-only'),
      computePrototypeOrientationDiagnostics({
        mesh: null,
        previewMode: 'lip-only',
      }),
    )

    console.info('[Gridfinity lip prototype]', validation)

    return {
      mesh: null,
      meta: build.meta,
      summary: null,
      connectedComponentCount: 0,
      validation,
      infoPanel,
    }
  }

  let lipManifold = trackManifoldCreated('lip-only', build.manifold)

  try {
    const wasmMesh = lipManifold.getMesh()
    const plainMesh = copyManifoldMeshToPlain(wasmMesh)
    const summary = summarizeManifoldMesh(plainMesh)
    const connectedComponentCount = countManifoldComponentsSafe(lipManifold)
    const constructionStage = snapshotConstructionStage(lipManifold, 'lip-only-final')

    if (connectedComponentCount > 1) {
      logComponentInspection(
        'lip-only-final',
        inspectManifoldComponents(lipManifold, 'lip-only-final').map((report) => ({
          ...report,
          inferredBuilderPart: inferComponentBuilderPart(report),
        })),
      )
    }

    const topologyFailure = describeTopologyFailure({
      ...constructionStage,
      stage: 'lip-only-final',
    })

    const outerEqual =
      Math.abs(build.meta.measuredOuterSpanX - build.meta.measuredOuterSpanZ) < 0.06
    const minWallPositive = build.meta.minimumMaterialThicknessMm >= 0.55 - 0.02

    const validation = {
      presetId: build.meta.presetId,
      hasGeometry: true,
      connectedComponentCount,
      boundaryEdgeCount: summary.boundaryEdgeCount,
      nonManifoldEdgeCount: summary.nonManifoldEdgeCount,
      outerDimensionsEqual: outerEqual,
      minimumWallThicknessPositive: minWallPositive,
      topologyOk:
        connectedComponentCount === 1 &&
        summary.boundaryEdgeCount === 0 &&
        summary.nonManifoldEdgeCount === 0,
      topologyFailure,
      constructionStages: build.meta.constructionStages ?? null,
      firstMultiComponentStage: build.meta.firstMultiComponentStage ?? null,
    }

    console.info('[Gridfinity lip prototype]', {
      preset: build.meta.presetId,
      ...build.meta,
      validation,
      triangleCount: summary.triangleCount,
    })

    const infoPanel = appendOrientationDiagnostics(
      buildInfoPanelFromLip(
        build,
        summary,
        connectedComponentCount,
        validation,
        'lip-only',
      ),
      computePrototypeOrientationDiagnostics({
        mesh: plainMesh,
        previewMode: 'lip-only',
        lipMeta: build.meta,
      }),
    )

    return {
      mesh: plainMesh,
      meta: build.meta,
      summary,
      connectedComponentCount,
      validation,
      infoPanel,
      componentDiagnostics: build.meta?.componentDiagnostics ?? null,
    }
  } finally {
    deleteManifold('lip-only', lipManifold)
    lipManifold = null
  }
}
