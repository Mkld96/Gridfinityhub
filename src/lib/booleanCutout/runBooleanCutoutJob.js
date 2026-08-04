import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { buildGridfinityBlankBodyParams } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'
import { buildBlankBodyCacheKey } from './blankBodyCacheKey.js'
import { buildCuttersForCutoutObjects } from './buildCutterTriangleMesh.js'
import { PREVIEW_BASE_HEIGHT_MM } from '../gridfinity/previewBinLayout.js'
import { GRIDFINITY_UNIT_MM } from '../gridfinity/recommendGridSize.js'
import {
  computeCombinedDimensionsNumeric,
  recommendGridfinitySizeFromObjects,
} from '../cutoutObjects/combinedObjectBounds.js'
import { getEnabledCutoutObjects, getObjectRotation } from '../cutoutObjects/cutoutObjectState.js'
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
 * Build worker input from current cutout object collection.
 */
export function buildBooleanCutoutJobInput({
  cutoutObjects,
  gridfinitySettings,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
}) {
  const enabledObjects = getEnabledCutoutObjects(cutoutObjects)
  if (enabledObjects.length === 0) {
    throw new Error('Enable at least one object before generating a cutout.')
  }

  const preliminaryPreview = {
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm: gridfinitySettings.previewWallHeightMm,
    widthMm: gridfinitySettings.gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridfinitySettings.gridY * GRIDFINITY_UNIT_MM,
    objectRecessMm: 0,
  }

  const combinedDimensions =
    computeCombinedDimensionsNumeric(enabledObjects, preliminaryPreview) ??
    enabledObjects[0].dimensionsNumeric

  const combinedRecommendation = recommendGridfinitySizeFromObjects(
    enabledObjects,
    preliminaryPreview,
  )

  const primaryObject = enabledObjects[0]
  const orientationQuaternion = getObjectRotation(primaryObject)

  const specT0 = performance.now()
  const spec = computePreviewBinSpec(
    combinedDimensions,
    combinedRecommendation,
    {
      gridX: gridfinitySettings.gridX,
      gridY: gridfinitySettings.gridY,
      previewClearanceMm: gridfinitySettings.previewClearanceMm,
      previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
      previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
      geometry: primaryObject.geometry,
      orientationQuaternion,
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
  const cutters = buildCuttersForCutoutObjects(enabledObjects, previewForPlacement)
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
    cutters,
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
      repairNotice: input.cutters?.[0]?.diagnostics?.userNotice ?? null,
      cutterDiagnostics: input.cutters?.[0]?.diagnostics ?? null,
    }
  } catch (error) {
    if (isBooleanCutoutCancelledError(error)) {
      throw error
    }
    throw error
  }
}

export { cancelActiveBooleanCutout, isBooleanCutoutCancelledError }
