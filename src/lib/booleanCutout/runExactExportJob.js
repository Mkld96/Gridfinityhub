import {
  computeCombinedDimensionsNumeric,
  recommendGridfinitySizeFromObjects,
} from '../cutoutObjects/combinedObjectBounds.js'
import { buildGridfinityBlankBodyParams } from '../gridfinity/blankBody/buildGridfinityBlankBody.js'
import { computePreviewBinSpec } from '../gridfinity/previewBinDimensions.js'
import { PREVIEW_BASE_HEIGHT_MM } from '../gridfinity/previewBinLayout.js'
import { GRIDFINITY_UNIT_MM } from '../gridfinity/recommendGridSize.js'
import { generateBooleanCutout } from './generateBooleanCutout.js'
import { prepareExportCutters } from './prepareExportCutters.js'

function buildPreviewSpecFromSnapshot(snapshot) {
  const { gridfinitySettings } = snapshot
  const preliminaryPreview = {
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm: gridfinitySettings.previewWallHeightMm,
    widthMm: gridfinitySettings.gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridfinitySettings.gridY * GRIDFINITY_UNIT_MM,
    objectRecessMm: 0,
  }

  const combinedDimensions =
    computeCombinedDimensionsNumeric(
      snapshot.cutoutObjects,
      preliminaryPreview,
    ) ?? snapshot.cutoutObjects[0]?.dimensionsNumeric

  const combinedRecommendation = recommendGridfinitySizeFromObjects(
    snapshot.cutoutObjects,
    preliminaryPreview,
  )

  return computePreviewBinSpec(combinedDimensions, combinedRecommendation, {
    gridX: gridfinitySettings.gridX,
    gridY: gridfinitySettings.gridY,
    previewClearanceMm: gridfinitySettings.previewClearanceMm,
    previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
    previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
    geometry: snapshot.cutoutObjects[0]?.geometry,
    orientationQuaternion: null,
  })
}

function yieldToUi() {
  return new Promise((resolve) => {
    requestAnimationFrame(resolve)
  })
}

/**
 * Run exact boolean export from an immutable snapshot without touching editor state.
 */
export async function runExactExportJob(snapshot, callbacks = {}) {
  const { onProgress, onCutterProgress, onCutterPrepared } = callbacks

  onProgress?.({ phase: 'preparing-blank' })
  await yieldToUi()

  const spec = buildPreviewSpecFromSnapshot(snapshot)
  const previewForPlacement = {
    visible: true,
    baseHeightMm: spec.baseHeightMm,
    wallHeightMm: spec.wallHeightMm,
    objectRecessMm: spec.objectRecessMm,
    widthMm: spec.widthMm,
    depthMm: spec.depthMm,
  }

  const block = buildGridfinityBlankBodyParams(spec, {
    undersideStyle: snapshot.devUndersideStyle ?? undefined,
    exteriorFootprintProfile: snapshot.devExteriorFootprintProfile ?? undefined,
    undersideHeightScale: snapshot.devUndersideHeightScale ?? undefined,
    undersideVerticalDistribution:
      snapshot.devUndersideVerticalDistribution ?? undefined,
    slopeInsetPerSide: snapshot.devSlopeInsetPerSide ?? undefined,
  })

  const cutters = await prepareExportCutters({
    cutoutObjects: snapshot.cutoutObjects,
    binPreviewBase: previewForPlacement,
    onCutterProgress,
    onCutterPrepared,
    ignoreInternalCavities: snapshot.ignoreInternalCavities === true,
  })

  onProgress?.({ phase: 'combining-cutters' })
  await yieldToUi()
  onProgress?.({ phase: 'subtracting-cutouts' })

  const result = await generateBooleanCutout({
    block,
    cutters,
    skipNonIntersectingCutters: true,
  })

  return result
}
