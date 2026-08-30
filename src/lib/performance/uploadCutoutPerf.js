const ENABLED = import.meta.env?.DEV === true
const VERBOSE =
  ENABLED && import.meta.env.VITE_GRIDFINITY_PERF_VERBOSE === '1'

let testForceEnabled = false

function isPerfEnabled() {
  return ENABLED || testForceEnabled
}

/** @type {Map<string, number>} */
const marks = new Map()

/** @type {Record<string, unknown>} */
const uploadSession = {
  id: null,
  uploadOperationId: null,
  booleanRequestCount: 0,
  supersededRequestCount: 0,
  initialBooleanStarted: false,
  initialBooleanCompleted: false,
  initialPhase: 'open',
  initialPhaseFingerprint: null,
  initialScheduleAttempts: 0,
  initialAcceptedSchedules: 0,
  initialBooleanRequests: 0,
  interactionScheduleAttempts: 0,
  interactionAcceptedSchedules: 0,
  interactionBooleanRequests: 0,
  inFlightFingerprint: null,
  uploadInitScheduleClaimed: false,
  acceptedInitialExactFingerprint: null,
  scheduleLog: [],
  workerStartLog: [],
  booleanRequestCorrelationLog: [],
  deduplicatedScheduleAttempts: 0,
  acceptedWorkerFingerprints: [],
  scheduleAttemptSeq: 0,
}

function resetUploadSessionState() {
  uploadSession.id = null
  uploadSession.uploadOperationId = null
  uploadSession.booleanRequestCount = 0
  uploadSession.supersededRequestCount = 0
  uploadSession.initialBooleanStarted = false
  uploadSession.initialBooleanCompleted = false
  uploadSession.initialPhase = 'open'
  uploadSession.initialPhaseFingerprint = null
  uploadSession.initialScheduleAttempts = 0
  uploadSession.initialAcceptedSchedules = 0
  uploadSession.initialBooleanRequests = 0
  uploadSession.interactionScheduleAttempts = 0
  uploadSession.interactionAcceptedSchedules = 0
  uploadSession.interactionBooleanRequests = 0
  uploadSession.inFlightFingerprint = null
  uploadSession.uploadInitScheduleClaimed = false
  uploadSession.acceptedInitialExactFingerprint = null
  uploadSession.scheduleLog = []
  uploadSession.workerStartLog = []
  uploadSession.booleanRequestCorrelationLog = []
  uploadSession.deduplicatedScheduleAttempts = 0
  uploadSession.acceptedWorkerFingerprints = []
  uploadSession.scheduleAttemptSeq = 0
}

export function isPerfVerbose() {
  return VERBOSE
}

export function perfVerboseLog(label, payload) {
  if (!VERBOSE) {
    return
  }
  console.info(label, payload)
}

export function getInitialPhase() {
  return uploadSession.initialPhase
}

/**
 * @param {string} trigger
 * @param {{ isCenterModel?: boolean, initialPhase?: string }} [options]
 */
export function classifyBooleanRequest(trigger, options = {}) {
  const initialPhase = options.initialPhase ?? uploadSession.initialPhase
  if (options.isCenterModel) {
    return 'center-model'
  }
  if (trigger === 'history-undo' || trigger === 'history-redo') {
    return 'history'
  }
  if (trigger === 'deferred-after-interaction') {
    return 'transform'
  }
  if (trigger === 'single-object-restored') {
    return 'single-object-restored'
  }
  if (trigger === 'accurate-background-enabled') {
    return 'settings'
  }
  if (trigger === 'upload-init-complete') {
    return 'initial'
  }
  if (trigger === 'manual-update') {
    return 'manual'
  }
  if (trigger === 'fingerprint-change') {
    return initialPhase === 'complete' ? 'settings' : 'other'
  }
  return 'other'
}

/**
 * @param {string} trigger
 * @param {{ initialPhase?: string, uploadInitScheduleClaimed?: boolean }} [options]
 */
export function shouldSuppressUploadSettlingFingerprintChange(trigger, options = {}) {
  if (trigger !== 'fingerprint-change') {
    return false
  }
  const initialPhase = options.initialPhase ?? uploadSession.initialPhase
  const uploadInitClaimed =
    options.uploadInitScheduleClaimed ?? uploadSession.uploadInitScheduleClaimed
  const initialBooleanStarted =
    options.initialBooleanStarted ?? uploadSession.initialBooleanStarted

  if (initialPhase === 'pending') {
    return true
  }

  return (
    initialPhase === 'open' &&
    uploadInitClaimed &&
    !initialBooleanStarted
  )
}

export function markInitialPhasePending(fingerprint = null) {
  if (!isPerfEnabled() || uploadSession.initialPhase === 'complete') {
    return
  }
  uploadSession.initialPhase = 'pending'
  if (fingerprint) {
    uploadSession.initialPhaseFingerprint = fingerprint
  }
}

export function markInitialPhaseComplete(fingerprint = null) {
  if (!isPerfEnabled()) {
    return
  }
  uploadSession.initialPhase = 'complete'
  uploadSession.initialBooleanCompleted = true
  if (fingerprint) {
    uploadSession.acceptedInitialExactFingerprint = fingerprint
  }
}

export function nextScheduleAttemptId() {
  uploadSession.scheduleAttemptSeq += 1
  return uploadSession.scheduleAttemptSeq
}

function classifyScheduleTrigger(trigger) {
  if (trigger === 'deferred-after-interaction') {
    return 'interaction'
  }
  if (
    trigger === 'upload-init-complete' ||
    trigger === 'single-object-restored' ||
    trigger === 'accurate-background-enabled'
  ) {
    return 'initial'
  }
  if (trigger === 'fingerprint-change') {
    return uploadSession.initialPhase === 'complete' ? 'settings' : 'upload-settling'
  }
  return 'other'
}

function logBooleanRequestCorrelation(entry) {
  if (!isPerfEnabled()) {
    return
  }
  uploadSession.booleanRequestCorrelationLog.push(entry)
  console.info('[boolean-request-correlation]', {
    requestId: entry.requestId,
    uploadId: entry.uploadId ?? uploadSession.id,
    uploadOperationId: entry.uploadOperationId ?? uploadSession.uploadOperationId,
    sourceTrigger: entry.sourceTrigger,
    fingerprint: entry.fingerprint,
    scheduleAttemptId: entry.scheduleAttemptId ?? null,
    acceptedSchedule: entry.acceptedSchedule ?? false,
    workerStarted: entry.workerStarted ?? false,
    superseded: entry.superseded ?? false,
    classification: entry.classification,
  })
}

export function beginUploadPerfSession(sessionId, uploadOperationId = null) {
  if (!isPerfEnabled()) {
    return
  }
  resetUploadSessionState()
  uploadSession.id = sessionId
  uploadSession.uploadOperationId = uploadOperationId
  marks.clear()
  perfMark('upload.session.start')
}

export function resetUploadPerfSessionForTests() {
  resetUploadSessionState()
  marks.clear()
}

export function __testOnlyEnablePerf() {
  testForceEnabled = true
}

export function __testOnlyDisablePerf() {
  testForceEnabled = false
}

export function perfMark(name) {
  if (!isPerfEnabled()) {
    return
  }
  marks.set(name, performance.now())
}

export function perfMeasure(name, startMark, endMark = null) {
  if (!isPerfEnabled()) {
    return null
  }
  const start = marks.get(startMark)
  const end = endMark ? marks.get(endMark) : performance.now()
  if (start == null || end == null) {
    return null
  }
  const durationMs = end - start
  console.info(`[perf] ${name}: ${durationMs.toFixed(1)} ms`)
  return durationMs
}

export function logScheduleCutout({
  trigger,
  sessionId = uploadSession.id,
  requestId = null,
  fingerprint = null,
  debounceMs = null,
  skipped = null,
  caller = null,
  enabledObjectCount = null,
  isInitializingUpload = null,
  activeRequestId = null,
  pendingFingerprint = null,
  storedFingerprint = null,
  scheduleAttemptId = null,
}) {
  if (!isPerfEnabled()) {
    return null
  }

  const resolvedScheduleAttemptId =
    scheduleAttemptId ?? nextScheduleAttemptId()
  const scheduleClass = classifyScheduleTrigger(trigger)
  if (scheduleClass === 'initial') {
    uploadSession.initialScheduleAttempts += 1
    if (!skipped) {
      uploadSession.initialAcceptedSchedules += 1
    }
  } else if (scheduleClass === 'interaction') {
    uploadSession.interactionScheduleAttempts += 1
    if (!skipped) {
      uploadSession.interactionAcceptedSchedules += 1
    }
  }

  const entry = {
    trigger,
    requestId,
    fingerprint,
    skipped,
    timestamp: performance.now(),
    caller,
    enabledObjectCount,
    isInitializingUpload,
    activeRequestId,
    pendingFingerprint,
    storedFingerprint,
    debounceMs,
    sessionId,
    scheduleAttemptId: resolvedScheduleAttemptId,
  }
  uploadSession.scheduleLog.push(entry)
  if (skipped) {
    uploadSession.deduplicatedScheduleAttempts += 1
  }
  console.info('[perf] scheduleCutout', entry)
  return resolvedScheduleAttemptId
}

export function logSkippedDuplicateBooleanRequest(reason) {
  if (!isPerfEnabled()) {
    return
  }
  console.info('[perf] skippedDuplicateBooleanRequest', { reason })
}

export function clearInitialExactScheduleAcceptance() {
  uploadSession.acceptedInitialExactFingerprint = null
  if (uploadSession.initialPhase === 'pending') {
    uploadSession.initialPhase = 'open'
    uploadSession.initialPhaseFingerprint = null
  }
}

export function getUploadPerfSessionId() {
  return uploadSession.id
}

export function getUploadOperationId() {
  return uploadSession.uploadOperationId
}

export function hasInitialBooleanWorkerStarted() {
  return uploadSession.initialBooleanStarted
}

export function tryClaimUploadInitSchedule() {
  if (!isPerfEnabled()) {
    return true
  }
  if (uploadSession.uploadInitScheduleClaimed) {
    return false
  }
  uploadSession.uploadInitScheduleClaimed = true
  return true
}

export function shouldSkipDuplicateInitialExactSchedule(fingerprint) {
  if (!isPerfEnabled() || !fingerprint) {
    return false
  }
  return (
    uploadSession.acceptedInitialExactFingerprint === fingerprint &&
    uploadSession.initialBooleanCompleted
  )
}

export function markInitialExactScheduleAccepted(fingerprint) {
  if (!isPerfEnabled() || !fingerprint) {
    return
  }
  uploadSession.acceptedInitialExactFingerprint = fingerprint
  markInitialPhasePending(fingerprint)
}

export function tryClaimExactGenerationStart(fingerprint) {
  if (!fingerprint) {
    return false
  }
  if (uploadSession.inFlightFingerprint === fingerprint) {
    if (isPerfEnabled()) {
      logSkippedDuplicateBooleanRequest('in-flight-same-fingerprint')
    }
    return false
  }
  uploadSession.inFlightFingerprint = fingerprint
  return true
}

export function releaseExactGenerationStart(fingerprint) {
  if (fingerprint && uploadSession.inFlightFingerprint === fingerprint) {
    uploadSession.inFlightFingerprint = null
  }
}

export function recordBooleanCacheReplay({
  trigger,
  requestId,
  fingerprint,
  scheduleAttemptId = null,
  isCenterModel = false,
}) {
  const classification = classifyBooleanRequest(trigger, { isCenterModel })
  logBooleanRequestCorrelation({
    requestId,
    uploadId: uploadSession.id,
    uploadOperationId: uploadSession.uploadOperationId,
    sourceTrigger: trigger,
    fingerprint,
    scheduleAttemptId,
    acceptedSchedule: false,
    workerStarted: false,
    superseded: false,
    cacheHit: true,
    classification,
    recorded: false,
  })
}

export function recordBooleanRequestStarted({
  trigger,
  requestId,
  fingerprint,
  requestType = null,
  objectCount = null,
  scheduleAttemptId = null,
  acceptedSchedule = true,
  isCenterModel = false,
  workerStarted = true,
}) {
  if (!isPerfEnabled()) {
    return { recorded: false }
  }

  const classification = classifyBooleanRequest(trigger, { isCenterModel })

  const duplicateEntry = uploadSession.workerStartLog.find(
    (entry) =>
      entry.fingerprint === fingerprint &&
      entry.recorded !== false &&
      !entry.superseded,
  )
  if (duplicateEntry) {
    logBooleanRequestCorrelation({
      requestId,
      uploadId: uploadSession.id,
      uploadOperationId: uploadSession.uploadOperationId,
      sourceTrigger: trigger,
      fingerprint,
      scheduleAttemptId,
      acceptedSchedule,
      workerStarted: false,
      superseded: false,
      cacheHit: false,
      classification,
      recorded: false,
      duplicateOf: duplicateEntry.requestId,
    })
    logSkippedDuplicateBooleanRequest('duplicate-fingerprint-request')
    return { recorded: false, duplicateOf: duplicateEntry.requestId }
  }

  uploadSession.booleanRequestCount += 1
  if (classification === 'initial') {
    uploadSession.initialBooleanStarted = true
    uploadSession.initialBooleanRequests += 1
  } else if (classification === 'transform') {
    uploadSession.interactionBooleanRequests += 1
  }

  const startedAt = performance.now()
  const workerStartEntry = {
    trigger,
    requestId,
    fingerprint,
    startedAt,
    requestType,
    objectCount,
    sessionId: uploadSession.id,
    classification,
    scheduleAttemptId,
    acceptedSchedule,
    workerStarted,
    superseded: false,
    recorded: true,
  }
  uploadSession.workerStartLog.push(workerStartEntry)
  if (
    fingerprint &&
    !uploadSession.acceptedWorkerFingerprints.includes(fingerprint)
  ) {
    uploadSession.acceptedWorkerFingerprints.push(fingerprint)
  }

  logBooleanRequestCorrelation({
    requestId,
    uploadId: uploadSession.id,
    uploadOperationId: uploadSession.uploadOperationId,
    sourceTrigger: trigger,
    fingerprint,
    scheduleAttemptId,
    acceptedSchedule,
    workerStarted,
    superseded: false,
    cacheHit: false,
    classification,
    recorded: true,
  })

  console.info('[perf] boolean request started', {
    count: uploadSession.booleanRequestCount,
    trigger,
    requestId,
    requestType,
    objectCount,
    sessionId: uploadSession.id,
    startedAt,
    classification,
  })
  console.info('[perf] boolean worker start', workerStartEntry)
  if (VERBOSE && fingerprint) {
    perfVerboseLog('[perf] boolean fingerprint', fingerprint)
  }

  return { recorded: true }
}

export function recordBooleanRequestSuperseded({ requestId, reason }) {
  if (!isPerfEnabled()) {
    return
  }
  uploadSession.supersededRequestCount += 1
  const entry = uploadSession.workerStartLog.find(
    (workerStart) => workerStart.requestId === requestId,
  )
  if (entry) {
    entry.superseded = true
  }
  console.info('[perf] boolean request superseded', { requestId, reason })
}

export function recordWorkerTimings(timings) {
  if (!isPerfEnabled()) {
    return
  }
  console.info('[perf] worker stages (ms)', timings)
}

export function logUploadPerfSummary(extra = {}) {
  if (!isPerfEnabled()) {
    return
  }
  perfMeasure('upload.total-to-visible-object', 'upload.file.selected', 'upload.model.visible')
  perfMeasure('upload.total-to-cutout', 'upload.file.selected', 'upload.cutout.ready')
  console.info('[perf] upload summary', {
    sessionId: uploadSession.id,
    booleanRequests: uploadSession.booleanRequestCount,
    supersededRequests: uploadSession.supersededRequestCount,
    initialBooleanStarted: uploadSession.initialBooleanStarted,
    initialPhase: uploadSession.initialPhase,
    initialScheduleAttempts: uploadSession.initialScheduleAttempts,
    initialAcceptedSchedules: uploadSession.initialAcceptedSchedules,
    initialBooleanRequests: uploadSession.initialBooleanRequests,
    interactionScheduleAttempts: uploadSession.interactionScheduleAttempts,
    interactionAcceptedSchedules: uploadSession.interactionAcceptedSchedules,
    interactionBooleanRequests: uploadSession.interactionBooleanRequests,
    scheduleEvents: uploadSession.scheduleLog.length,
    workerStarts: uploadSession.workerStartLog,
    correlationLog: uploadSession.booleanRequestCorrelationLog,
    ...extra,
  })

  assertInitialBooleanRequestLimit()
  logInitialBooleanSummary()
}

export function logInitialBooleanSummary() {
  if (!isPerfEnabled()) {
    return
  }
  const acceptedRequests = uploadSession.workerStartLog.filter(
    (entry) => entry.classification === 'initial' && entry.recorded !== false && !entry.superseded,
  ).length
  console.info('[initial-boolean-summary]', {
    uploadId: uploadSession.id,
    uploadOperationId: uploadSession.uploadOperationId,
    scheduleAttempts: uploadSession.initialScheduleAttempts,
    acceptedRequests,
    deduplicatedAttempts: uploadSession.deduplicatedScheduleAttempts,
    supersededRequests: uploadSession.supersededRequestCount,
    fingerprints: [...uploadSession.acceptedWorkerFingerprints],
    initialPhase: uploadSession.initialPhase,
  })
}

function assertInitialBooleanRequestLimit() {
  if (!isPerfEnabled()) {
    return
  }
  const recordedInitialRequests = uploadSession.workerStartLog.filter(
    (entry) => entry.classification === 'initial' && entry.recorded !== false && !entry.superseded,
  ).length
  if (
    uploadSession.initialBooleanStarted &&
    recordedInitialRequests > 1 &&
    uploadSession.supersededRequestCount === 0
  ) {
    console.warn(
      '[perf] assertion: initialBooleanRequestsPerUpload > 1 without superseded jobs',
      {
        booleanRequests: uploadSession.booleanRequestCount,
        initialBooleanRequests: uploadSession.initialBooleanRequests,
        initialScheduleAttempts: uploadSession.initialScheduleAttempts,
        initialAcceptedSchedules: uploadSession.initialAcceptedSchedules,
        scheduleLog: uploadSession.scheduleLog,
        workerStartLog: uploadSession.workerStartLog,
        correlationLog: uploadSession.booleanRequestCorrelationLog,
      },
    )
  }
}

export function logMeshCounts({ uploadedTriangles, finalTriangles }) {
  if (!isPerfEnabled()) {
    return
  }
  console.info('[perf] mesh counts', {
    uploadedTriangles,
    finalTriangles,
  })
}

export function logMainThreadPrepStages(stages) {
  if (!isPerfEnabled()) {
    return
  }
  console.info('[perf] main-thread prep (ms)', stages)
}
