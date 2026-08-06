import { getInitialPhase } from '../performance/uploadCutoutPerf.js'

const SUMMARY_DELAY_MS = 10_000

let testForceEnabled = false

function isTimelineEnabled() {
  return import.meta.env?.DEV === true || testForceEnabled
}

let uploadOperationSequence = 0

/** @type {string | null} */
let activeUploadOperationId = null

/** @type {ReturnType<typeof createTimelineState> | null} */
let timelineState = null

/** @type {ReturnType<typeof setTimeout> | null} */
let summaryTimerId = null

function createTimelineState(uploadOperationId) {
  return {
    uploadOperationId,
    sequenceNumber: 0,
    eventOrder: [],
    fingerprintsObserved: [],
    fingerprintTransitions: [],
    readinessOrder: [],
    readinessRecorded: new Set(),
    acceptedRequestCount: 0,
    workerStartCount: 0,
    schedulingEffectMountCount: 0,
    debounceCleanupCount: 0,
    layoutEffectCleanupCount: 0,
    uploadSessionResetCount: 0,
    exactRendered: false,
    exactRenderedAt: null,
    uploadStartedAt: null,
    firstInteractionAfterUpload: null,
    userInteractionSeen: false,
    acceptedScheduleAttemptIds: new Set(),
    workerStartedRequestIds: new Set(),
    finalRenderSource: null,
    exactResultExists: false,
    exactResultValid: false,
    lastEvent: null,
    stopReason: null,
    summaryEmitted: false,
    objectId: null,
    assetId: null,
    meshRevision: 0,
    lastFingerprint: null,
    lastObservedFingerprint: null,
    scheduledFingerprints: new Set(),
    deduplicatedFingerprints: new Set(),
    lifecycle: {
      geometryReady: false,
      orientationReady: false,
      placementReady: false,
      settingsReady: false,
      uploadInitCompleted: false,
      fingerprint: null,
    },
  }
}

export function __testOnlyEnableInitialUploadDiagnostics() {
  testForceEnabled = true
}

export function __testOnlyDisableInitialUploadDiagnostics() {
  testForceEnabled = false
}

export function createUploadOperationId() {
  uploadOperationSequence += 1
  return `upload-op-${uploadOperationSequence}-${Date.now()}`
}

export function getUploadOperationId() {
  return activeUploadOperationId
}

export function isInitialUploadTimelineActive() {
  return Boolean(activeUploadOperationId && timelineState && !timelineState.summaryEmitted)
}

export function beginInitialUploadTimeline({
  uploadOperationId,
  fileName = null,
} = {}) {
  if (!isTimelineEnabled()) {
    return uploadOperationId ?? null
  }

  if (summaryTimerId != null) {
    clearTimeout(summaryTimerId)
    summaryTimerId = null
  }

  activeUploadOperationId = uploadOperationId ?? createUploadOperationId()
  timelineState = createTimelineState(activeUploadOperationId)
  timelineState.uploadStartedAt = performance.now()

  logInitialUploadTimelineEvent({
    event: 'file-selected',
    fileName,
  })

  scheduleInitialUploadFinalSummary()
  return activeUploadOperationId
}

export function endInitialUploadTimelineForTests() {
  if (summaryTimerId != null) {
    clearTimeout(summaryTimerId)
    summaryTimerId = null
  }
  activeUploadOperationId = null
  timelineState = null
}

export function setInitialUploadObjectContext({
  objectId = null,
  assetId = null,
  meshRevision = 0,
} = {}) {
  if (!timelineState) {
    return
  }
  if (objectId != null) {
    timelineState.objectId = objectId
  }
  if (assetId != null) {
    timelineState.assetId = assetId
  }
  if (meshRevision != null) {
    timelineState.meshRevision = meshRevision
  }
}

function buildTimelinePayload(partial, context = {}) {
  const readiness = context.uploadBooleanReadiness ?? null
  return {
    uploadOperationId: activeUploadOperationId,
    objectId: partial.objectId ?? context.objectId ?? timelineState?.objectId ?? null,
    assetId: partial.assetId ?? context.assetId ?? timelineState?.assetId ?? null,
    meshRevision:
      partial.meshRevision ??
      context.meshRevision ??
      timelineState?.meshRevision ??
      0,
    geometryReady:
      partial.geometryReady ??
      context.geometryReady ??
      timelineState?.lifecycle.geometryReady ??
      false,
    orientationReady:
      partial.orientationReady ??
      context.orientationReady ??
      timelineState?.lifecycle.orientationReady ??
      false,
    placementReady:
      partial.placementReady ??
      context.placementReady ??
      timelineState?.lifecycle.placementReady ??
      false,
    settingsReady:
      partial.settingsReady ??
      context.settingsReady ??
      readiness?.settingsMerged ??
      timelineState?.lifecycle.settingsReady ??
      false,
    uploadInitCompleted:
      partial.uploadInitCompleted ??
      context.uploadInitCompleted ??
      timelineState?.lifecycle.uploadInitCompleted ??
      false,
    fingerprint:
      partial.fingerprint ??
      context.fingerprint ??
      timelineState?.lifecycle.fingerprint ??
      null,
    activeRequestId:
      partial.activeRequestId ??
      partial.requestId ??
      context.activeRequestId ??
      null,
    activeRequestFingerprint:
      partial.activeRequestFingerprint ?? context.activeRequestFingerprint ?? null,
    scheduleAttempted: partial.scheduleAttempted ?? null,
    scheduleAccepted: partial.scheduleAccepted ?? null,
    skipReason:
      partial.skipReason ??
      partial.scheduleSkippedReason ??
      partial.stopReason ??
      null,
    workerStarted: partial.workerStarted ?? null,
    workerCompleted: partial.workerCompleted ?? null,
    resultAccepted: partial.resultAccepted ?? null,
    renderSource: partial.renderSource ?? context.renderSource ?? null,
    ...partial,
  }
}

export function logInitialUploadTimelineEvent(partial, context = {}) {
  if (!isTimelineEnabled() || !timelineState || !activeUploadOperationId) {
    return
  }

  timelineState.sequenceNumber += 1
  const payload = {
    ...buildTimelinePayload(partial, context),
    sequenceNumber: timelineState.sequenceNumber,
    timestamp: performance.now(),
    event: partial.event,
  }

  timelineState.eventOrder.push(payload.event)
  timelineState.lastEvent = payload.event

  if (payload.fingerprint && !timelineState.fingerprintsObserved.includes(payload.fingerprint)) {
    timelineState.fingerprintsObserved.push(payload.fingerprint)
  }

  if (payload.uploadInitCompleted) {
    timelineState.lifecycle.uploadInitCompleted = true
  }
  if (payload.geometryReady) {
    timelineState.lifecycle.geometryReady = true
  }
  if (payload.orientationReady) {
    timelineState.lifecycle.orientationReady = true
  }
  if (payload.placementReady) {
    timelineState.lifecycle.placementReady = true
  }
  if (payload.settingsReady) {
    timelineState.lifecycle.settingsReady = true
  }
  if (payload.fingerprint) {
    timelineState.lifecycle.fingerprint = payload.fingerprint
    timelineState.lastFingerprint = payload.fingerprint
  }
  if (payload.resultAccepted === true) {
    timelineState.exactResultExists = true
    timelineState.exactResultValid = true
  }
  if (payload.resultAccepted === false) {
    timelineState.exactResultValid = false
  }
  if (payload.renderSource) {
    timelineState.finalRenderSource = payload.renderSource
  }
  if (payload.scheduleAccepted === true && payload.fingerprint) {
    timelineState.scheduledFingerprints.add(payload.fingerprint)
  }
  if (payload.stopReason) {
    timelineState.stopReason = payload.stopReason
  }

  if (payload.event === 'worker-start' && payload.activeRequestId != null) {
    const requestId = payload.activeRequestId
    if (!timelineState.workerStartedRequestIds.has(requestId)) {
      timelineState.workerStartedRequestIds.add(requestId)
      timelineState.workerStartCount += 1
      timelineState.acceptedRequestCount = timelineState.workerStartedRequestIds.size
    }
  }

  if (
    payload.event === 'schedule-accepted' &&
    payload.requestId != null &&
    !timelineState.workerStartedRequestIds.has(payload.requestId)
  ) {
    timelineState.acceptedScheduleAttemptIds.add(payload.requestId)
  }

  console.info('[initial-upload-timeline]', payload)
}

export function recordInitialUploadReadiness(stage, details = {}) {
  if (!isTimelineEnabled() || !timelineState) {
    return
  }
  if (timelineState.readinessRecorded.has(stage)) {
    return
  }
  timelineState.readinessRecorded.add(stage)
  timelineState.readinessOrder.push(stage)
  logInitialUploadTimelineEvent({
    event: 'readiness',
    readinessStage: stage,
    ...details,
  })
}

export function logInitialUploadFingerprintTransition({
  previousFingerprint = null,
  nextFingerprint,
  changedFields = [],
  activeRequestFingerprint = null,
  action,
}) {
  if (!isTimelineEnabled() || !timelineState || !activeUploadOperationId) {
    return
  }

  timelineState.fingerprintTransitions.push({
    previousFingerprint,
    nextFingerprint,
    changedFields,
    activeRequestFingerprint,
    action,
  })

  if (action === 'scheduled' && nextFingerprint) {
    timelineState.scheduledFingerprints.add(nextFingerprint)
  }
  if (action === 'deduplicated' && nextFingerprint) {
    timelineState.deduplicatedFingerprints.add(nextFingerprint)
  }

  console.info('[initial-upload-fingerprint-transition]', {
    uploadOperationId: activeUploadOperationId,
    previousFingerprint,
    nextFingerprint,
    changedFields,
    activeRequestFingerprint,
    action,
  })
}

export function recordInitialUploadSchedulingEffectMount() {
  if (!timelineState) {
    return
  }
  timelineState.schedulingEffectMountCount += 1
  logInitialUploadTimelineEvent({
    event: 'scheduling-effect-mount',
    strictModeDoubleMount: timelineState.schedulingEffectMountCount > 1,
    mountCount: timelineState.schedulingEffectMountCount,
  })
}

export function recordInitialUploadSchedulingEffectCleanup(reason = 'effect-cleanup') {
  if (!timelineState) {
    return
  }
  logInitialUploadTimelineEvent({
    event: 'scheduling-effect-cleanup',
    cleanupReason: reason,
  })
}

export function recordInitialUploadDebounceCancelled(reason = 'debounce-cancelled') {
  if (!timelineState) {
    return
  }
  timelineState.debounceCleanupCount += 1
  logInitialUploadTimelineEvent({
    event: 'debounce-cancelled',
    cleanupReason: reason,
    debounceCleanupCount: timelineState.debounceCleanupCount,
  })
}

export function recordInitialUploadLayoutEffectCleanup({
  capturedSession = null,
  capturedOperationId = null,
  terminal = false,
} = {}) {
  if (!timelineState) {
    return
  }
  timelineState.layoutEffectCleanupCount += 1
  logInitialUploadTimelineEvent({
    event: 'layout-effect-cleanup',
    layoutEffectCleanupCount: timelineState.layoutEffectCleanupCount,
    strictModeDoubleMount: timelineState.layoutEffectCleanupCount > 0,
    capturedSession,
    capturedOperationId,
    terminal,
  })
}

export function recordInitialUploadSessionReset({
  previousSession = null,
  nextSession = null,
  uploadInitCompletedReset = false,
  prevFingerprintReset = false,
} = {}) {
  if (!timelineState) {
    return
  }
  timelineState.uploadSessionResetCount += 1
  logInitialUploadTimelineEvent({
    event: 'upload-session-reset',
    previousSession,
    nextSession,
    uploadInitCompletedReset,
    prevFingerprintReset,
    uploadSessionResetCount: timelineState.uploadSessionResetCount,
  })
}

export function recordInitialUploadUserInteraction(interactionType = 'unknown') {
  if (!isTimelineEnabled() || !timelineState) {
    return
  }
  if (timelineState.userInteractionSeen) {
    return
  }
  timelineState.userInteractionSeen = true
  timelineState.firstInteractionAfterUpload = interactionType
  logInitialUploadTimelineEvent({
    event: 'user-interaction',
    interactionType,
  })
}

export function notifyInitialUploadExactRendered(renderSource) {
  if (!timelineState) {
    return
  }
  if (timelineState.exactRendered && timelineState.finalRenderSource === renderSource) {
    return
  }
  timelineState.exactRendered = true
  timelineState.exactRenderedAt = performance.now()
  timelineState.finalRenderSource = renderSource
  logInitialUploadTimelineEvent({
    event: 'exact-rendered',
    renderSource,
    exactResultExists: true,
    exactResultValid: true,
    exactRenderedBeforeInteraction: !timelineState.userInteractionSeen,
  })
  emitInitialUploadFinalSummary('exact-rendered')
}

function scheduleInitialUploadFinalSummary() {
  if (!isTimelineEnabled()) {
    return
  }
  if (summaryTimerId != null) {
    clearTimeout(summaryTimerId)
  }
  summaryTimerId = setTimeout(() => {
    summaryTimerId = null
    emitInitialUploadFinalSummary('timeout-10s')
  }, SUMMARY_DELAY_MS)
}

export function emitInitialUploadFinalSummary(stopReason = 'manual') {
  if (!isTimelineEnabled() || !timelineState || timelineState.summaryEmitted) {
    return
  }

  timelineState.summaryEmitted = true
  if (summaryTimerId != null) {
    clearTimeout(summaryTimerId)
    summaryTimerId = null
  }

  const exactRenderedBeforeInteraction =
    timelineState.exactRendered && !timelineState.userInteractionSeen
  const recoveredAfterInteraction =
    timelineState.exactRendered && timelineState.userInteractionSeen
  const immediateSuccess = exactRenderedBeforeInteraction
  const timeToExactMs =
    timelineState.exactRenderedAt != null && timelineState.uploadStartedAt != null
      ? timelineState.exactRenderedAt - timelineState.uploadStartedAt
      : null

  console.info('[initial-upload-final-summary]', {
    uploadOperationId: activeUploadOperationId,
    success: timelineState.exactRendered,
    immediateSuccess,
    recoveredAfterInteraction,
    exactRenderedBeforeInteraction,
    firstInteractionAfterUpload: timelineState.firstInteractionAfterUpload,
    timeToExactMs:
      timeToExactMs != null ? Math.round(timeToExactMs * 10) / 10 : null,
    finalRenderSource: timelineState.finalRenderSource,
    exactResultExists: timelineState.exactResultExists,
    exactResultValid: timelineState.exactResultValid,
    acceptedRequestCount: timelineState.acceptedRequestCount,
    workerStartCount: timelineState.workerStartCount,
    fingerprintsObserved: [...timelineState.fingerprintsObserved],
    lastEvent: timelineState.lastEvent,
    stopReason: timelineState.stopReason ?? stopReason,
    eventOrder: [...timelineState.eventOrder],
    readinessOrder: [...timelineState.readinessOrder],
    fingerprintTransitions: [...timelineState.fingerprintTransitions],
    schedulingEffectMountCount: timelineState.schedulingEffectMountCount,
    debounceCleanupCount: timelineState.debounceCleanupCount,
    layoutEffectCleanupCount: timelineState.layoutEffectCleanupCount,
    uploadSessionResetCount: timelineState.uploadSessionResetCount,
    scheduledFingerprints: [...timelineState.scheduledFingerprints],
    deduplicatedFingerprints: [...timelineState.deduplicatedFingerprints],
    initialPhase: getInitialPhase(),
  })
}

/**
 * Maps lifecycle snapshot partials from useCutoutRegeneration to timeline events.
 * Ignores empty/no-op snapshot calls.
 */
export function syncInitialUploadLifecycleSnapshot(partial, context = {}) {
  if (!isTimelineEnabled() || !timelineState || !activeUploadOperationId) {
    return
  }
  if (!partial || Object.keys(partial).length === 0) {
    return
  }

  const merged = buildTimelinePayload(partial, context)

  if (partial.regenerationEffectRan) {
    recordInitialUploadSchedulingEffectMount()
    return
  }

  if (partial.uploadInitCompleted) {
    recordInitialUploadReadiness('upload-initialization', merged)
    logInitialUploadTimelineEvent(
      {
        event: 'upload-init-complete',
        uploadInitCompleted: true,
        ...merged,
      },
      context,
    )
    return
  }

  if (partial.workerStarted === true) {
    const requestId = partial.requestId ?? merged.activeRequestId
    logInitialUploadTimelineEvent(
      {
        event: 'worker-start',
        workerStarted: true,
        requestId,
        activeRequestId: requestId,
        ...merged,
      },
      context,
    )
    return
  }

  if (partial.workerCompleted === true) {
    logInitialUploadTimelineEvent(
      {
        event: 'worker-complete',
        workerCompleted: true,
        ...merged,
      },
      context,
    )
    return
  }

  if (partial.resultAccepted === true) {
    logInitialUploadTimelineEvent(
      {
        event: 'result-accepted',
        resultAccepted: true,
        ...merged,
      },
      context,
    )
    return
  }

  if (partial.resultAccepted === false) {
    logInitialUploadTimelineEvent(
      {
        event: 'result-rejected',
        resultAccepted: false,
        skipReason: partial.resultRejectedReason ?? partial.stopReason ?? null,
        ...merged,
      },
      context,
    )
    return
  }

  if (partial.scheduleAttempted === true) {
    logInitialUploadTimelineEvent(
      {
        event: 'schedule-attempt',
        scheduleAttempted: true,
        scheduleAccepted: partial.scheduleAccepted ?? null,
        ...merged,
      },
      context,
    )

    if (partial.scheduleAccepted === true) {
      if (partial.fingerprint) {
        recordInitialUploadReadiness('fingerprint', { fingerprint: partial.fingerprint })
        logInitialUploadFingerprintTransition({
          previousFingerprint: timelineState.lastFingerprint,
          nextFingerprint: partial.fingerprint,
          changedFields: [],
          activeRequestFingerprint: merged.activeRequestFingerprint,
          action: 'scheduled',
        })
      }
      logInitialUploadTimelineEvent(
        {
          event: 'schedule-accepted',
          scheduleAttempted: true,
          scheduleAccepted: true,
          ...merged,
        },
        context,
      )
      return
    }

    const skipReason = partial.scheduleSkippedReason ?? partial.stopReason ?? 'unknown'
    const dedupeActions = new Set([
      'already-authoritative',
      'already-active-same-fingerprint',
      'already-scheduled-same-fingerprint',
      'already-initial-scheduled-same-fingerprint',
      'cache-reused',
    ])
    if (partial.fingerprint && dedupeActions.has(skipReason)) {
      logInitialUploadFingerprintTransition({
        previousFingerprint: timelineState.lastFingerprint,
        nextFingerprint: partial.fingerprint,
        changedFields: [],
        activeRequestFingerprint: merged.activeRequestFingerprint,
        action: skipReason === 'cache-reused' ? 'deduplicated' : 'deduplicated',
      })
    } else if (
      partial.fingerprint &&
      skipReason === 'initializing-upload'
    ) {
      logInitialUploadFingerprintTransition({
        previousFingerprint: timelineState.lastFingerprint,
        nextFingerprint: partial.fingerprint,
        changedFields: [],
        activeRequestFingerprint: merged.activeRequestFingerprint,
        action: 'ignored',
      })
    }

    logInitialUploadTimelineEvent(
      {
        event: 'schedule-skipped',
        scheduleAttempted: true,
        scheduleAccepted: false,
        skipReason,
        stopReason: skipReason,
        ...merged,
      },
      context,
    )
    return
  }

  if (partial.fingerprint && partial.stopReason === 'fingerprint-effect-upload-settling-suppressed') {
    logInitialUploadFingerprintTransition({
      previousFingerprint: timelineState.lastFingerprint,
      nextFingerprint: partial.fingerprint,
      changedFields: [],
      activeRequestFingerprint: merged.activeRequestFingerprint,
      action: 'ignored',
    })
  }

  if (partial.stopReason) {
    logInitialUploadTimelineEvent(
      {
        event: 'lifecycle-stop',
        stopReason: partial.stopReason,
        ...merged,
      },
      context,
    )
  }
}

export function observeInitialUploadFingerprint({
  fingerprint,
  previousFingerprint = null,
  changedFields = [],
  activeRequestFingerprint = null,
  source = 'fingerprint-effect',
}) {
  if (!isTimelineEnabled() || !timelineState || !fingerprint) {
    return
  }
  if (timelineState.lastObservedFingerprint === fingerprint) {
    return
  }
  timelineState.lastObservedFingerprint = fingerprint

  recordInitialUploadReadiness('fingerprint', { fingerprint, source })

  if (previousFingerprint && previousFingerprint !== fingerprint) {
    logInitialUploadFingerprintTransition({
      previousFingerprint,
      nextFingerprint: fingerprint,
      changedFields,
      activeRequestFingerprint,
      action: 'ignored',
    })
  }

  logInitialUploadTimelineEvent({
    event: 'fingerprint-observed',
    fingerprint,
    previousFingerprint,
    source,
    activeRequestFingerprint,
  })
}
