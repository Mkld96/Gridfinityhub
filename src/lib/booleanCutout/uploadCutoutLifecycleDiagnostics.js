import { getUploadPerfSessionId } from '../performance/uploadCutoutPerf.js'

const ENABLED = import.meta.env?.DEV === true

/** @type {Record<string, unknown>} */
let lifecycleSnapshot = {}

/** @type {Set<string>} */
const suppressedReasonsLogged = new Set()

/** @type {Set<string>} */
const staleActiveRecoveriesLogged = new Set()

/** @type {string|null} */
let lastReadinessStateKey = null

/** @type {string|null} */
let lastReadinessStateLabel = null

function readinessStateKey(readiness) {
  if (!readiness) {
    return 'none'
  }
  return [
    readiness.session ?? 0,
    readiness.settingsMerged ? 1 : 0,
    readiness.layoutSettled ? 1 : 0,
  ].join(':')
}

function missingReadinessRequirements(readiness, extras = {}) {
  const missing = []
  if (!extras.cutoutObjectsPresent) {
    missing.push('objects')
  }
  if (!extras.sourceGeometryReady) {
    missing.push('geometry')
  }
  if (!extras.sharedBinPlacementReady) {
    missing.push('shared-bin-placement')
  }
  if (!readiness?.settingsMerged) {
    missing.push('settings')
  }
  if (!readiness?.layoutSettled) {
    missing.push('layout')
  }
  if (!extras.uploadInitCompleted) {
    missing.push('upload-init-complete')
  }
  if (!extras.fingerprintExists) {
    missing.push('fingerprint')
  }
  return missing
}

function stableSerialize(value) {
  return JSON.stringify(value)
}

export function resetUploadCutoutLifecycleDiagnostics() {
  lifecycleSnapshot = {}
  suppressedReasonsLogged.clear()
  staleActiveRecoveriesLogged.clear()
  lastReadinessStateKey = null
  lastReadinessStateLabel = null
}

export function computeUploadReadinessState(readiness) {
  const settingsMerged = Boolean(readiness?.settingsMerged)
  const layoutSettled = Boolean(readiness?.layoutSettled)
  if (!settingsMerged && !layoutSettled) {
    return 'awaiting-settings'
  }
  if (settingsMerged && !layoutSettled) {
    return 'awaiting-layout'
  }
  if (settingsMerged && layoutSettled) {
    return 'layout-ready'
  }
  return 'awaiting-settings'
}

export function missingUploadPipelineRequirements(readiness, extras = {}) {
  return missingReadinessRequirements(readiness, extras)
}

export function logUploadReadinessTransition({
  readiness,
  extras = {},
  trigger = 'unknown',
}) {
  if (!ENABLED) {
    return
  }

  const nextState = computeUploadReadinessState(readiness)
  const nextKey = readinessStateKey(readiness)
  if (nextKey === lastReadinessStateKey) {
    return
  }

  const previousState = lastReadinessStateLabel ?? 'initial'
  lastReadinessStateKey = nextKey
  lastReadinessStateLabel = nextState

  console.info('[upload-readiness-transition]', {
    uploadSessionId: getUploadPerfSessionId(),
    trigger,
    previousState,
    nextState,
    missingPipelineRequirements: missingReadinessRequirements(readiness, extras),
    session: readiness?.session ?? null,
    settingsMerged: Boolean(readiness?.settingsMerged),
    layoutSettled: Boolean(readiness?.layoutSettled),
  })
}

export function logStaleActiveRequestRecovered({
  fingerprint,
  previousActiveRequestId = null,
}) {
  if (!ENABLED) {
    return
  }

  const key = `${getUploadPerfSessionId()}:${fingerprint ?? 'none'}`
  if (staleActiveRecoveriesLogged.has(key)) {
    return
  }
  staleActiveRecoveriesLogged.add(key)

  console.info('[stale-active-request-recovered]', {
    uploadSessionId: getUploadPerfSessionId(),
    fingerprint,
    previousActiveRequestId,
    liveRequestFound: false,
  })
}

export function logCutoutRegenerationSuppressed(context) {
  if (!ENABLED) {
    return
  }

  const reason = context?.reason ?? 'unknown'
  if (suppressedReasonsLogged.has(reason)) {
    return
  }
  suppressedReasonsLogged.add(reason)

  console.info('[cutout-regeneration-suppressed]', {
    uploadSessionId: getUploadPerfSessionId(),
    reason,
    enabledObjectCount: context?.enabledObjectCount ?? null,
    objectId: context?.objectId ?? null,
    fingerprintExists: context?.fingerprintExists ?? null,
    geometryReady: context?.geometryReady ?? null,
    readinessComplete: context?.readinessComplete ?? null,
    transformInProgress: context?.transformInProgress ?? null,
    projectLoading: context?.projectLoading ?? null,
    activeRequestFingerprint: context?.activeRequestFingerprint ?? null,
    pendingRequestFingerprint: context?.pendingRequestFingerprint ?? null,
    uploadInitCompleted: context?.uploadInitCompleted ?? null,
    isInitializingUpload: context?.isInitializingUpload ?? null,
    location: context?.location ?? null,
  })
}

export function syncUploadCutoutLifecycle(patch) {
  if (!ENABLED) {
    return
  }

  const next = {
    ...lifecycleSnapshot,
    ...patch,
    uploadSessionId: patch.uploadSessionId ?? getUploadPerfSessionId(),
  }

  const serialized = stableSerialize(next)
  if (serialized === stableSerialize(lifecycleSnapshot)) {
    return
  }

  lifecycleSnapshot = next
  console.info('[upload-cutout-lifecycle]', { ...next })
}

export function deriveRenderSource({
  showExactCutout,
  showEditorBlank,
  geometryMode,
}) {
  if (showExactCutout) {
    return 'exact-cutout'
  }
  if (showEditorBlank) {
    return 'editor-blank'
  }
  if (geometryMode) {
    return `mode:${geometryMode}`
  }
  return 'none'
}
