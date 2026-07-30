import { getCombinedRotation } from '../modelOrientation/modelView.js'
import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { buildGridfinityBlankBodyParams } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'
import { buildBlankBodyCacheKey } from './blankBodyCacheKey.js'
import { buildCutterTriangleMesh } from './buildCutterTriangleMesh.js'
import {
  cancelActiveBooleanCutout,
  generateBooleanCutout,
  isBooleanCutoutCancelledError,
} from './generateBooleanCutout.js'
import {
  logMainThreadPrepStages,
  logMeshCounts,
  perfMark,
  perfMeasure,
} from '../performance/uploadCutoutPerf.js'

/**
 * Build worker input from current app model state (no React, no Manifold on main thread).
 */
export function buildBooleanCutoutJobInput({
  modelView,
  gridfinitySettings,
  positionOffset,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  if (!modelView?.geometry) {
    throw new Error('Upload a model before generating a cutout.')
  }

  const rotation = getCombinedRotation(
    modelView.autoOrientation,
    modelView.userRotation,
  )

  const specT0 = performance.now()
  const spec = computePreviewBinSpec(
    modelView.dimensionsNumeric,
    modelView.gridfinityRecommendation,
    {
      gridX: gridfinitySettings.gridX,
      gridY: gridfinitySettings.gridY,
      previewClearanceMm: gridfinitySettings.previewClearanceMm,
      previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
      previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
      geometry: modelView.geometry,
      orientationQuaternion: rotation,
    },
  )
  const specMs = performance.now() - specT0

  const previewForPlacement = {
    visible: true,
    baseHeightMm: spec.baseHeightMm,
    wallHeightMm: spec.wallHeightMm,
    objectRecessMm: spec.objectRecessMm,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
  }

  const cutterT0 = performance.now()
  const cutter = buildCutterTriangleMesh(
    modelView.geometry,
    rotation,
    positionOffset,
    previewForPlacement,
    {
      modelId: modelView.modelId,
      viewRevision: modelView.viewRevision,
    },
  )
  const cutterMs = performance.now() - cutterT0

  const blockT0 = performance.now()
  const block = buildGridfinityBlankBodyParams(spec, {
    undersideStyle: devUndersideStyle,
    exteriorFootprintProfile: devExteriorFootprintProfile,
    undersideHeightScale: devUndersideHeightScale,
    undersideVerticalDistribution: devUndersideVerticalDistribution,
    slopeInsetPerSide: devSlopeInsetPerSide,
  })
  const blockMs = performance.now() - blockT0

  logMainThreadPrepStages({
    specMs,
    cutterMs,
    blockParamsMs: blockMs,
    blankCacheKey: buildBlankBodyCacheKey(block),
  })

  return {
    block,
    cutter,
  }
}

export async function runBooleanCutoutJob(params) {
  perfMark('upload.cutout.prep.start')
  const input = buildBooleanCutoutJobInput(params)
  perfMark('upload.cutout.prep.end')
  perfMeasure(
    'upload.cutout.main-thread-prep',
    'upload.cutout.prep.start',
    'upload.cutout.prep.end',
  )

  try {
    const { authoritativeGeometry, renderGeometry, blankDiagnostics } =
      await generateBooleanCutout(input)

    const renderIndex = renderGeometry.getIndex()
    const renderPosition = renderGeometry.getAttribute('position')
    logMeshCounts({
      uploadedTriangles: null,
      finalTriangles: renderIndex
        ? renderIndex.count / 3
        : renderPosition
          ? renderPosition.count / 3
          : 0,
    })

    return {
      authoritativeGeometry,
      renderGeometry,
      blankDiagnostics,
      repairNotice: input.cutter?.diagnostics?.userNotice ?? null,
      cutterDiagnostics: input.cutter?.diagnostics ?? null,
    }
  } catch (error) {
    if (isBooleanCutoutCancelledError(error)) {
      throw error
    }
    throw error
  }
}

export { cancelActiveBooleanCutout, isBooleanCutoutCancelledError }
