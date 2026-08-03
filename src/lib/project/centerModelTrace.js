/** @typedef {'start' | 'state-committed' | 'schedule' | 'worker-start' | 'worker-result' | 'render-policy'} CenterTraceEvent */

let centerOperationSequence = 0

/** @type {Set<string>} */
const loggedCenterTraceEvents = new Set()

export function createCenterOperationId() {
  centerOperationSequence += 1
  return `center-${centerOperationSequence}-${Date.now()}`
}

function logCenterTraceOnce(centerOperationId, event, label, payload) {
  if (!import.meta.env?.DEV || !centerOperationId) {
    return false
  }
  const key = `${centerOperationId}:${event}`
  if (loggedCenterTraceEvents.has(key)) {
    return false
  }
  loggedCenterTraceEvents.add(key)
  console.info(label, payload)
  return true
}

export function logCenterTraceStart({
  centerOperationId,
  objectId,
  enabledObjectCount,
  transformBefore,
  fingerprintBefore,
}) {
  logCenterTraceOnce(centerOperationId, 'start', '[center-trace-start]', {
    centerOperationId,
    objectId,
    enabledObjectCount,
    transformBefore,
    fingerprintBefore,
  })
}

export function logCenterTraceStateCommitted({
  centerOperationId,
  objectId = null,
  transformAfter,
  authoritativeTransform,
  fingerprintBefore = null,
  fingerprintAfter,
  fingerprintsDiffer,
}) {
  logCenterTraceOnce(centerOperationId, 'state-committed', '[center-trace-state-committed]', {
    centerOperationId,
    objectId,
    transformAfter,
    authoritativeTransform,
    fingerprintBefore,
    fingerprintAfter,
    fingerprintsDiffer,
  })
}

export function logCenterTraceFailed({
  centerOperationId,
  objectId = null,
  stage,
  reason,
}) {
  logCenterTraceOnce(centerOperationId, 'failed', '[center-trace-failed]', {
    centerOperationId,
    objectId,
    stage,
    reason,
  })
}

export function logCenterTraceSchedule({
  centerOperationId,
  fingerprint,
  attempted,
  accepted,
  deduplicated,
  suppressionReason = null,
  pendingFingerprint = null,
  activeFingerprint = null,
  cachedFingerprint = null,
}) {
  logCenterTraceOnce(centerOperationId, 'schedule', '[center-trace-schedule]', {
    centerOperationId,
    fingerprint,
    attempted,
    accepted,
    deduplicated,
    suppressionReason,
    pendingFingerprint,
    activeFingerprint,
    cachedFingerprint,
  })
}

export function logCenterTraceWorkerStart({
  centerOperationId,
  requestId,
  fingerprint,
}) {
  logCenterTraceOnce(centerOperationId, 'worker-start', '[center-trace-worker-start]', {
    centerOperationId,
    requestId,
    fingerprint,
  })
}

export function logCenterTraceWorkerResult({
  centerOperationId,
  requestId,
  resultFingerprint,
  currentFingerprint,
  accepted,
  rejectionReason = null,
}) {
  logCenterTraceOnce(centerOperationId, 'worker-result', '[center-trace-worker-result]', {
    centerOperationId,
    requestId,
    resultFingerprint,
    currentFingerprint,
    accepted,
    rejectionReason,
  })
}

export function logCenterTraceRenderPolicy({
  centerOperationId,
  exactResultExists,
  exactResultValid,
  exactResultFingerprint,
  currentFingerprint,
  selectedRenderSource,
}) {
  logCenterTraceOnce(centerOperationId, 'render-policy', '[center-trace-render-policy]', {
    centerOperationId,
    exactResultExists,
    exactResultValid,
    exactResultFingerprint,
    currentFingerprint,
    selectedRenderSource,
  })
}

/** Resolve render source label matching editor bin policy (diagnostics only). */
export function resolveCenterTraceRenderSource({
  enabledObjectCount,
  showExactInEditor,
  geometryMode,
}) {
  if (showExactInEditor) {
    return 'single-exact'
  }
  if (enabledObjectCount >= 2) {
    return 'multi-blank'
  }
  if (enabledObjectCount === 1) {
    return geometryMode === 'exact-ready' ? 'single-exact' : 'single-blank'
  }
  return 'none'
}

/** @internal Test helper */
export function resetCenterModelTraceForTests() {
  loggedCenterTraceEvents.clear()
  centerOperationSequence = 0
}
