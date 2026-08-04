import { createCutoutObjectFromLoad, cutoutObjectToModelView } from './cutoutObjectState.js'
import { computeSharedBinPlacement } from './combinedObjectBounds.js'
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

  const sharedBinPlacement = computeSharedBinPlacement(
    [object],
    gridfinitySettings,
  )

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
