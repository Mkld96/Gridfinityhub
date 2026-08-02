/** Interactive editor vs exact Manifold geometry lifecycle. */
export const GeometryMode = {
  INTERACTIVE: 'interactive',
  GENERATING_EXACT: 'generating-exact',
  EXACT_READY: 'exact-ready',
  ERROR: 'error',
}

/** Background exact regeneration after idle — one enabled object. */
export const SINGLE_OBJECT_REGEN_MS = 350

/** Background exact regeneration after idle — two or more enabled objects. */
export const MULTI_OBJECT_REGEN_MS = 1800

export function getBackgroundExactDebounceMs(enabledObjectCount) {
  return enabledObjectCount <= 1
    ? SINGLE_OBJECT_REGEN_MS
    : MULTI_OBJECT_REGEN_MS
}

export function getEditorStatusLabel(
  geometryMode,
  isExactStale,
  enabledObjectCount = 1,
) {
  if (enabledObjectCount >= 2) {
    if (geometryMode === GeometryMode.GENERATING_EXACT) {
      return 'Generating exact model…'
    }
    return `Editing with ${enabledObjectCount} objects`
  }

  if (geometryMode === GeometryMode.GENERATING_EXACT) {
    return 'Updating accurate model…'
  }
  if (geometryMode === GeometryMode.ERROR) {
    return null
  }
  if (isExactStale || geometryMode === GeometryMode.INTERACTIVE) {
    return 'Editing'
  }
  return null
}
