import { cutoutObjectToModelView } from '../cutoutObjects/cutoutObjectState.js'
import {
  DEFAULT_GRIDFINITY_SETTINGS,
  mergeGridfinitySettingsFromCutoutObjects,
  refreshPreviewPlacementFields,
} from '../gridfinity/gridfinitySettingsState.js'

/**
 * Recompute derived preview placement limits after project restore so sliders
 * (e.g. object recess) are not left with stale min/max from defaults.
 */
export function finalizeRestoredGridfinitySettings(
  blankSettings,
  cutoutObjects,
  selectedObjectId,
) {
  const base = {
    ...DEFAULT_GRIDFINITY_SETTINGS,
    ...blankSettings,
  }
  const primary =
    cutoutObjects.find((object) => object.id === selectedObjectId) ??
    cutoutObjects[0] ??
    null

  if (!primary) {
    return base
  }

  const merged = mergeGridfinitySettingsFromCutoutObjects(
    base,
    cutoutObjects,
    primary,
  )

  return refreshPreviewPlacementFields(
    {
      ...merged,
      previewObjectRecessMm: primary.recessMm ?? merged.previewObjectRecessMm,
      previewClearanceMm: primary.clearanceMm ?? merged.previewClearanceMm,
    },
    cutoutObjectToModelView(primary),
  )
}
