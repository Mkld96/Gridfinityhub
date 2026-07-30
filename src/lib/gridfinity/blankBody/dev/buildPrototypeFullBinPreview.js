import Module from 'manifold-3d'
import { GRIDFINITY_UNIT_MM } from '../../recommendGridSize.js'
import { createAxisAlignedBox, subtractManifold, unionManifoldParts } from '../manifoldBox.js'
import { getManifoldBounds, getManifoldMeshBounds } from '../manifoldMeshBounds.js'
import { summarizeManifoldMesh } from '../meshMeshSummary.js'
import { createPrototypeGridfinityTopLip } from './createPrototypeGridfinityTopLip.js'
import { buildLipDiagnosticsInfo } from './prototypeLipProfile.js'
import { createPrototypeRoundedGridfinityFoot } from './createPrototypeRoundedGridfinityFoot.js'
import {
  getPrototypeBinDimensions,
  PROTOTYPE_BIN_WALL_THICKNESS_MM,
} from './prototypeBinPreviewConfig.js'
import {
  appendOrientationDiagnostics,
  appendFeatureAnchors,
  computePrototypeOrientationDiagnostics,
} from './prototypeOrientationDiagnostics.js'
import { computePrototypeFeatureAnchors } from './prototypeFullBinWorldOrientation.js'
import { getPrototypeFootCellCenters } from './prototypeFootGridLayout.js'
import {
  copyManifoldMeshToPlain,
  deleteManifold,
  trackManifoldCreated,
} from './prototypeManifoldLifetime.js'
import {
  cleanupIntegrationManifold,
  integrateLipWithFullBin,
} from './prototypeFullBinLipIntegration.js'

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

function buildHollowBinBody(wasm, { widthMm, depthMm, baseHeightMm, wallHeightMm }) {
  const wallT = PROTOTYPE_BIN_WALL_THICKNESS_MM
  const lipOverlap = 0.15
  const outerHeight = baseHeightMm + wallHeightMm + lipOverlap
  const outerCenterY = outerHeight / 2

  const outer = trackManifoldCreated(
    'bin-outer',
    createAxisAlignedBox(wasm, widthMm, outerHeight, depthMm, 0, outerCenterY, 0),
  )

  const innerW = Math.max(1, widthMm - wallT * 2)
  const innerD = Math.max(1, depthMm - wallT * 2)
  const cavityHeight = wallHeightMm + lipOverlap + 0.2
  const cavityCenterY = baseHeightMm + cavityHeight / 2 - 0.05

  const cavity = trackManifoldCreated(
    'bin-cavity-cutter',
    createAxisAlignedBox(wasm, innerW, cavityHeight, innerD, 0, cavityCenterY, 0),
  )

  return trackManifoldCreated('bin-body', subtractManifold(outer, cavity))
}

function buildPrototypeFeetUnion(wasm, gridX, gridY, connectionMinY) {
  const centers = getPrototypeFootCellCenters(gridX, gridY, GRIDFINITY_UNIT_MM)
  const feet = centers.map(({ centerX, centerZ }, index) =>
    trackManifoldCreated(
      `foot-cell-${index}`,
      createPrototypeRoundedGridfinityFoot(wasm, {
        centerX,
        centerZ,
        gridUnitMm: GRIDFINITY_UNIT_MM,
        connectionMinY,
        includeNeck: true,
      }).manifold,
    ),
  )

  return trackManifoldCreated('feet-union', unionManifoldParts(wasm, feet))
}

export async function buildPrototypeFullBinPreview({
  presetId = 'default',
  gridX = 1,
  gridY = 1,
  wallHeightMm = 21,
} = {}) {
  const wasm = await getManifoldWasmForDev()
  const bin = getPrototypeBinDimensions(gridX, gridY, wallHeightMm)

  let assembly = null
  let binBodyBeforeLip = null

  try {
    const body = buildHollowBinBody(wasm, bin)
    const bodyBounds = getManifoldBounds(body)

    const feet = buildPrototypeFeetUnion(wasm, gridX, gridY, bodyBounds.minY)
    const feetBounds = getManifoldBounds(feet)

    binBodyBeforeLip = trackManifoldCreated(
      'bin-body-before-lip',
      unionManifoldParts(wasm, [body, feet]),
    )

    let lipBuild = null
    let integration = null

    if (presetId !== 'none') {
      lipBuild = createPrototypeGridfinityTopLip(wasm, presetId, {
        binGrid: { gridX, gridY },
        applyPlacement: false,
      })

      if (lipBuild.manifold) {
        integration = integrateLipWithFullBin(wasm, {
          lipAtOrigin: lipBuild.manifold,
          lipMeta: lipBuild.meta,
          binBodyBeforeLip,
          bin,
        })

        if (!integration.topologyOk) {
          cleanupIntegrationManifold(integration.manifold)
          return {
            mesh: null,
            summary: null,
            lipValidation: {
              hasGeometry: true,
              topologyOk: false,
              integrationReport: integration,
            },
            infoPanel: null,
            featureAnchors: null,
            error: integration.failureMessage,
            componentDiagnostics: lipBuild.meta?.componentDiagnostics ?? null,
          }
        }

        assembly = integration.manifold
        binBodyBeforeLip = null
        lipBuild.meta = {
          ...lipBuild.meta,
          ...integration.positionedLipMeta,
          lipProfileMarkers: {
            lipTop: {
              x: 0,
              y: integration.placement.lipTopY,
              z: 0,
            },
            innerSlopeEnd: {
              x: 0,
              y:
                integration.placement.lipBottomY +
                (lipBuild.meta.slopeEndHeight ?? lipBuild.meta.lowerVerticalInnerWallHeightMm),
              z: 0,
            },
            lipBottom: {
              x: 0,
              y: integration.placement.lipBottomY,
              z: 0,
            },
          },
        }
      } else {
        assembly = binBodyBeforeLip
        binBodyBeforeLip = null
      }
    } else {
      assembly = binBodyBeforeLip
      binBodyBeforeLip = null
    }

    const wasmMesh = assembly.getMesh()
    const plainMesh = copyManifoldMeshToPlain(wasmMesh)
    const summary = summarizeManifoldMesh(plainMesh)
    const assemblyBounds = getManifoldMeshBounds(plainMesh)

    const lipHeight = lipBuild?.meta?.totalHeightMm ?? 0
    const totalHeightMm = bin.baseHeightMm + bin.wallHeightMm + lipHeight

    const combinedStage = integration?.stages?.find((stage) => stage.stage === 'combinedBodyAndLip')

    const lipValidation =
      presetId === 'none'
        ? { topologyOk: true, hasGeometry: false }
        : {
            hasGeometry: true,
            connectedComponentCount: combinedStage?.connectedComponentCount ?? 0,
            boundaryEdgeCount: combinedStage?.boundaryEdgeCount ?? null,
            nonManifoldEdgeCount: combinedStage?.nonManifoldEdgeCount ?? null,
            minimumWallThicknessPositive: lipBuild?.meta?.visibleLipThicknessMm > 0,
            topologyOk: integration?.topologyOk ?? false,
            integrationReport: integration,
            hiddenConnectionRingUsed: integration?.hiddenConnectionRingUsed ?? false,
            lipBodyIntersectionVolumeMm3: integration?.intersection?.volumeMm3 ?? null,
            placement: integration?.placement ?? null,
          }

    let infoPanel = buildLipDiagnosticsInfo(
      lipBuild?.meta ?? { presetId: 'none', hasGeometry: false },
      integration?.lipSummary ?? null,
      lipValidation.connectedComponentCount ?? 0,
      {
        activePreset: presetId,
        previewMode: 'full-bin',
        gridSize: `${gridX}×${gridY}`,
        binHeightMm: wallHeightMm,
        binTotalHeightMm: totalHeightMm,
        validation: lipValidation,
      },
    )

    infoPanel.triangleCount = summary.triangleCount

    const featureAnchors = computePrototypeFeatureAnchors({
      bin,
      lipMeta: lipBuild?.meta ?? null,
      feetBounds,
      assemblyBounds,
    })

    infoPanel = appendOrientationDiagnostics(
      infoPanel,
      computePrototypeOrientationDiagnostics({
        mesh: plainMesh,
        previewMode: 'full-bin',
        binFloorY: bin.floorY,
        lipMeta: lipBuild?.meta ?? null,
        featureAnchors,
      }),
    )
    infoPanel = appendFeatureAnchors(infoPanel, featureAnchors)

    console.info('[Gridfinity lip prototype full bin]', infoPanel)

    return {
      mesh: plainMesh,
      summary,
      lipValidation,
      infoPanel,
      featureAnchors,
    }
  } finally {
    deleteManifold('assembly', assembly)
    deleteManifold('bin-body-before-lip', binBodyBeforeLip)
    assembly = null
    binBodyBeforeLip = null
  }
}
