import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { buildGridfinityBlankBodyParams } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'
import { buildBlankDevJobOverrides } from '../gridfinity/blankBody/resolveBlankDevOptions.js'
import { buildBlankBodyCacheKey } from './blankBodyCacheKey.js'
import { buildCuttersForCutoutObjects } from './buildCutterTriangleMesh.js'
import { computeSharedBinPlacement, computeObjectBinPlacement } from '../cutoutObjects/combinedObjectBounds.js'
import { getEnabledCutoutObjects } from '../cutoutObjects/cutoutObjectState.js'
import {
  cancelActiveBooleanCutout,
  generateBooleanCutout,
  isBooleanCutoutCancelledError,
} from './generateBooleanCutout.js'
import { logBooleanJobFailed } from './booleanJobDiagnostics.js'
import { logProdCutoutFailed } from './prodCutoutDiagnostics.js'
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
  devToolsEnabled = false,
  devUndersideStyle,
  devExteriorFootprintProfile,
  devUndersideHeightScale,
  devUndersideVerticalDistribution,
  devSlopeInsetPerSide,
  ignoreInternalCavities = false,
}) {
  const enabledObjects = getEnabledCutoutObjects(cutoutObjects)
  if (enabledObjects.length === 0) {
    throw new Error('Enable at least one object before generating a cutout.')
  }

  const sharedPlacement = computeSharedBinPlacement(cutoutObjects, gridfinitySettings)
  if (!sharedPlacement) {
    throw new Error('Could not resolve shared bin placement for boolean cutout.')
  }

  const specT0 = performance.now()
  const spec = sharedPlacement
  const specMs = performance.now() - specT0

  const previewForPlacement = {
    baseHeightMm: spec.baseHeightMm,
    wallHeightMm: spec.wallHeightMm,
    objectRecessMm: spec.objectRecessMm,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
  }

  const cutterT0 = performance.now()
  const cutters = buildCuttersForCutoutObjects(
    enabledObjects,
    previewForPlacement,
    sharedPlacement,
    { ignoreInternalCavities },
  )
  const cutterMs = performance.now() - cutterT0

  const blockT0 = performance.now()
  const block = buildGridfinityBlankBodyParams(
    spec,
    buildBlankDevJobOverrides({
      devToolsEnabled,
      devUndersideStyle,
      devExteriorFootprintProfile,
      devUndersideHeightScale,
      devUndersideVerticalDistribution,
      devSlopeInsetPerSide,
    }),
  )
  const blockMs = performance.now() - blockT0

  logMainThreadPrepStages({
    specMs,
    cutterMs,
    blockParamsMs: blockMs,
    blankCacheKey: buildBlankBodyCacheKey(block),
    deferredOuterShell: cutters.some((cutter) => cutter.deferOuterShell === true),
  })

  return {
    block,
    cutters,
  }
}

export async function runBooleanCutoutJob(params) {
  const { trace = null, ...jobParams } = params
  perfMark('upload.cutout.prep.start')
  let input = null
  try {
    input = buildBooleanCutoutJobInput(jobParams)
  } catch (error) {
    logProdCutoutFailed({
      requestId: trace?.requestId ?? null,
      stage: 'main-thread-prep',
      error,
    })
    logBooleanJobFailed({
      requestId: trace?.requestId ?? null,
      trigger: trace?.trigger ?? null,
      stage: 'main-thread-prep',
      error,
      blankCacheKey: trace?.blankCacheKey ?? null,
      objectId: trace?.objectId ?? null,
    })
    throw error
  }
  perfMark('upload.cutout.prep.end')
  perfMeasure(
    'upload.cutout.main-thread-prep',
    'upload.cutout.prep.start',
    'upload.cutout.prep.end',
  )

  const blankCacheKey =
    trace?.blankCacheKey ?? buildBlankBodyCacheKey(input.block)

  try {
    const { authoritativeGeometry, renderGeometry, blankDiagnostics, subtractionInspection } =
      await generateBooleanCutout({
        ...input,
        trace: {
          ...trace,
          blankCacheKey,
        },
      })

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
      subtractionInspection: subtractionInspection ?? null,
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
