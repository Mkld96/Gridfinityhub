import { createCutoutObjectFromLoad, cutoutObjectToModelView } from './cutoutObjectState.js'
import { computeSharedBinPlacement } from './combinedObjectBounds.js'
import {
  logInitialUploadTimelineEvent,
  recordInitialUploadReadiness,
  setInitialUploadObjectContext,
} from '../booleanCutout/initialUploadTimelineDiagnostics.js'
import {
  applyAutoGridSize,
  gridfinitySettingsFromModel,
  isEffectiveAutoGridSizeEnabled,
  mergeGridfinitySettingsFromCutoutObjects,
  preserveManualGridDimensions,
} from '../gridfinity/gridfinitySettingsState.js'

/**
 * Authoritative post-parse upload finalization shared by popup-first and replace flows.
 * Applies the same gridfinity merge + auto-grid + placement sequence as the
 * objectsSuggestionKey effect, synchronously before React commit.
 *
 * @param {{
 *   loadResult: object,
 *   finalizePlacement: (object: object, settings: object) => object,
 *   autoGridSizeEnabled?: boolean,
 *   previousGridfinitySettings?: object | null,
 *   enabledObjectCount?: number,
 * }} options
 */
export function finalizeUploadedCutoutObject({
  loadResult,
  finalizePlacement,
  autoGridSizeEnabled = true,
  previousGridfinitySettings = null,
  enabledObjectCount = 1,
}) {
  let object = createCutoutObjectFromLoad(loadResult)
  recordInitialUploadReadiness('source-geometry', {
    geometryReady: Boolean(object.geometry),
  })
  recordInitialUploadReadiness('normalized-geometry', {
    geometryReady: Boolean(object.geometry),
  })
  logInitialUploadTimelineEvent({
    event: 'asset-committed',
    objectId: object.id,
    assetId: object.assetId,
    meshRevision: object.meshRevision ?? 0,
    geometryReady: Boolean(object.geometry),
  })
  if (object.autoOrientation) {
    logInitialUploadTimelineEvent({
      event: 'orientation-committed',
      objectId: object.id,
      assetId: object.assetId,
      orientationReady: true,
    })
    recordInitialUploadReadiness('auto-orientation', { orientationReady: true })
  }
  const baseSettings = gridfinitySettingsFromModel(cutoutObjectToModelView(object))

  let gridfinitySettings = mergeGridfinitySettingsFromCutoutObjects(
    baseSettings,
    [object],
    object,
  )

  const effectiveAuto = isEffectiveAutoGridSizeEnabled(
    autoGridSizeEnabled,
    enabledObjectCount,
  )
  if (effectiveAuto) {
    gridfinitySettings = applyAutoGridSize(gridfinitySettings, true)
  } else if (previousGridfinitySettings) {
    gridfinitySettings = preserveManualGridDimensions(
      previousGridfinitySettings,
      gridfinitySettings,
    )
  }

  object = finalizePlacement(object, gridfinitySettings)
  logInitialUploadTimelineEvent({
    event: 'placement-preliminary',
    objectId: object.id,
    assetId: object.assetId,
    placementReady: true,
  })
  recordInitialUploadReadiness('placement-oriented-bounds', { placementReady: true })

  const sharedBinPlacement = computeSharedBinPlacement(
    [object],
    gridfinitySettings,
  )

  setInitialUploadObjectContext({
    objectId: object.id,
    assetId: object.assetId,
    meshRevision: object.meshRevision ?? 0,
  })

  logInitialUploadTimelineEvent({
    event: 'object-committed',
    objectId: object.id,
    assetId: object.assetId,
    meshRevision: object.meshRevision ?? 0,
    geometryReady: Boolean(object.geometry),
    orientationReady: Boolean(object.autoOrientation),
    placementReady: Boolean(sharedBinPlacement),
    settingsReady: true,
  })
  recordInitialUploadReadiness('gridfinity-settings', { settingsReady: true })

  return {
    object,
    gridfinitySettings,
    sharedBinPlacement,
    readiness: {
      geometryReady: Boolean(object.geometry),
      orientationReady: Boolean(object.autoOrientation),
      placementReady: Boolean(sharedBinPlacement),
      settingsReady: true,
    },
  }
}
