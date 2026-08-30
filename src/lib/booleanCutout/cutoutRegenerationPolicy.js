/** Worker / regeneration request kinds. */
export const CutoutRequestType = {
  SINGLE_BACKGROUND: 'single-background',
  EXPORT_EXACT: 'export-exact',
}

/**
 * Background exact booleans run only for a single enabled cutout object.
 * Multi-object exact geometry is generated on export only.
 */
export function shouldRunBackgroundExactGeneration(
  enabledObjectCount,
  accurateBackgroundModel = true,
) {
  return accurateBackgroundModel && enabledObjectCount === 1
}

const INITIAL_EXACT_SCHEDULE_TRIGGERS = new Set([
  'upload-init-complete',
  'fingerprint-change',
  'single-object-restored',
  'accurate-background-enabled',
])

export function isInitialExactScheduleTrigger(trigger) {
  return INITIAL_EXACT_SCHEDULE_TRIGGERS.has(trigger)
}

export function isHistoryExactScheduleTrigger(trigger) {
  return trigger === 'history-undo' || trigger === 'history-redo'
}

export function isManualExactScheduleTrigger(trigger) {
  return trigger === 'manual-update'
}

/**
 * When auto cutout update is disabled, only explicit manual schedules may run.
 */
export function shouldAllowAutomaticExactSchedule(autoCutoutUpdate, trigger) {
  if (autoCutoutUpdate !== false) {
    return true
  }
  return isManualExactScheduleTrigger(trigger)
}

/**
 * Shared same-fingerprint dedupe for all exact schedule/start paths.
 * Returns a skip reason string, or null when the schedule may proceed.
 */
export function resolveExactScheduleSkipReason({
  fingerprint,
  trigger,
  storedFingerprint = null,
  hasAuthoritativeGeometry = false,
  pendingFingerprint = null,
  activeFingerprint = null,
  activeRequestId = null,
  debouncePending = false,
  isInitializingUpload = false,
  enabledObjectCount = 0,
  accurateBackgroundModel = true,
  editorInteracting = false,
  cutoutRequired = true,
}) {
  if (!fingerprint) {
    return 'missing-fingerprint'
  }

  if (
    cutoutRequired === false &&
    trigger !== 'export-immediate'
  ) {
    return 'no-cutout-required'
  }

  if (isInitializingUpload) {
    return 'initializing-upload'
  }

  if (enabledObjectCount === 0) {
    return 'no-enabled-objects'
  }

  if (
    enabledObjectCount >= 2 &&
    trigger !== 'export-immediate'
  ) {
    return 'multi-object-no-background'
  }

  if (!accurateBackgroundModel && trigger !== 'export-immediate') {
    return 'accurate-background-disabled'
  }

  if (
    fingerprint === storedFingerprint &&
    hasAuthoritativeGeometry
  ) {
    return 'already-authoritative'
  }

  if (
    activeRequestId != null &&
    fingerprint === activeFingerprint
  ) {
    return 'already-active-same-fingerprint'
  }

  if (
    pendingFingerprint === fingerprint &&
    trigger !== 'export-immediate'
  ) {
    return 'already-scheduled-same-fingerprint'
  }

  if (editorInteracting && trigger !== 'export-immediate') {
    return 'editor-interacting'
  }

  return null
}

export function shouldShowExactCutoutMesh({
  enabledObjectCount,
  hasExactCutoutGeometry,
  exportInFlight,
  isExactAuthoritative = true,
}) {
  if (enabledObjectCount !== 1) {
    return false
  }
  if (exportInFlight) {
    return false
  }
  if (!isExactAuthoritative) {
    return false
  }
  return Boolean(hasExactCutoutGeometry)
}

export function shouldShowEditorBlank(hasCutoutObjects) {
  return Boolean(hasCutoutObjects)
}

/**
 * Editor scene visibility — stable bin mesh with layer visibility only.
 * Exact geometry is shown only when it matches the authoritative fingerprint.
 */
export function resolveEditorSceneVisibility({
  hasCutoutObjects,
  enabledObjectCount,
  hasExactCutoutGeometry,
  exportInFlight,
  isExactAuthoritative = true,
  cutoutRequired = true,
}) {
  const showExactCutout =
    cutoutRequired &&
    shouldShowExactCutoutMesh({
      enabledObjectCount,
      hasExactCutoutGeometry,
      exportInFlight,
      isExactAuthoritative,
    })

  const showEditorBlank =
    hasCutoutObjects && (enabledObjectCount >= 2 || !showExactCutout)

  return {
    showEditorBlank,
    showExactCutout,
  }
}
