const ENABLED = import.meta.env?.DEV === true
const VERBOSE =
  ENABLED && import.meta.env.VITE_GRIDFINITY_PERF_VERBOSE === '1'

/** @type {Map<string, number>} */
const marks = new Map()

/** @type {Record<string, unknown>} */
const uploadSession = {
  id: null,
  booleanRequestCount: 0,
  supersededRequestCount: 0,
  initialBooleanStarted: false,
  initialBooleanCompleted: false,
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

export function beginUploadPerfSession(sessionId) {
  if (!ENABLED) {
    return
  }
  uploadSession.id = sessionId
  uploadSession.booleanRequestCount = 0
  uploadSession.supersededRequestCount = 0
  uploadSession.initialBooleanStarted = false
  uploadSession.initialBooleanCompleted = false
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
  marks.clear()
  perfMark('upload.session.start')
}

export function resetUploadPerfSessionForTests() {
  uploadSession.id = null
  uploadSession.booleanRequestCount = 0
  uploadSession.supersededRequestCount = 0
  uploadSession.initialBooleanStarted = false
  uploadSession.initialBooleanCompleted = false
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
  marks.clear()
}

export function perfMark(name) {
  if (!ENABLED) {
    return
  }
  marks.set(name, performance.now())
}

export function perfMeasure(name, startMark, endMark = null) {
  if (!ENABLED) {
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

function classifyScheduleTrigger(trigger) {
  if (trigger === 'deferred-after-interaction') {
    return 'interaction'
  }
  if (
    trigger === 'upload-init-complete' ||
    trigger === 'fingerprint-change' ||
    trigger === 'single-object-restored' ||
    trigger === 'accurate-background-enabled'
  ) {
    return 'initial'
  }
  return 'other'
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
}) {
  if (!ENABLED) {
    return
  }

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
  }
  uploadSession.scheduleLog.push(entry)
  console.info('[perf] scheduleCutout', entry)
}

export function logSkippedDuplicateBooleanRequest(reason) {
  if (!ENABLED) {
    return
  }
  console.info('[perf] skippedDuplicateBooleanRequest', { reason })
}

export function tryClaimUploadInitSchedule() {
  if (!ENABLED) {
    return true
  }
  if (uploadSession.uploadInitScheduleClaimed) {
    return false
  }
  uploadSession.uploadInitScheduleClaimed = true
  return true
}

export function shouldSkipDuplicateInitialExactSchedule(fingerprint) {
  if (!ENABLED || !fingerprint) {
    return false
  }
  return uploadSession.acceptedInitialExactFingerprint === fingerprint
}

export function markInitialExactScheduleAccepted(fingerprint) {
  if (!ENABLED || !fingerprint) {
    return
  }
  uploadSession.acceptedInitialExactFingerprint = fingerprint
}

export function tryClaimExactGenerationStart(fingerprint) {
  if (!fingerprint) {
    return false
  }
  if (uploadSession.inFlightFingerprint === fingerprint) {
    if (ENABLED) {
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

export function recordBooleanRequestStarted({
  trigger,
  requestId,
  fingerprint,
  requestType = null,
  objectCount = null,
}) {
  if (!ENABLED) {
    return
  }
  uploadSession.booleanRequestCount += 1
  if (trigger === 'upload-init-complete') {
    uploadSession.initialBooleanStarted = true
  }
  if (classifyScheduleTrigger(trigger) === 'initial') {
    uploadSession.initialBooleanRequests += 1
  } else if (classifyScheduleTrigger(trigger) === 'interaction') {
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
  }
  uploadSession.workerStartLog.push(workerStartEntry)

  console.info('[perf] boolean request started', {
    count: uploadSession.booleanRequestCount,
    trigger,
    requestId,
    requestType,
    objectCount,
    sessionId: uploadSession.id,
    startedAt,
  })
  console.info('[perf] boolean worker start', workerStartEntry)
  if (VERBOSE && fingerprint) {
    perfVerboseLog('[perf] boolean fingerprint', fingerprint)
  }
}

export function recordBooleanRequestSuperseded({ requestId, reason }) {
  if (!ENABLED) {
    return
  }
  uploadSession.supersededRequestCount += 1
  console.info('[perf] boolean request superseded', { requestId, reason })
}

export function recordWorkerTimings(timings) {
  if (!ENABLED) {
    return
  }
  console.info('[perf] worker stages (ms)', timings)
}

export function logUploadPerfSummary(extra = {}) {
  if (!ENABLED) {
    return
  }
  perfMeasure('upload.total-to-visible-object', 'upload.file.selected', 'upload.model.visible')
  perfMeasure('upload.total-to-cutout', 'upload.file.selected', 'upload.cutout.ready')
  console.info('[perf] upload summary', {
    sessionId: uploadSession.id,
    booleanRequests: uploadSession.booleanRequestCount,
    supersededRequests: uploadSession.supersededRequestCount,
    initialBooleanStarted: uploadSession.initialBooleanStarted,
    initialScheduleAttempts: uploadSession.initialScheduleAttempts,
    initialAcceptedSchedules: uploadSession.initialAcceptedSchedules,
    initialBooleanRequests: uploadSession.initialBooleanRequests,
    interactionScheduleAttempts: uploadSession.interactionScheduleAttempts,
    interactionAcceptedSchedules: uploadSession.interactionAcceptedSchedules,
    interactionBooleanRequests: uploadSession.interactionBooleanRequests,
    scheduleEvents: uploadSession.scheduleLog.length,
    workerStarts: uploadSession.workerStartLog,
    ...extra,
  })

  assertInitialBooleanRequestLimit()
}

function assertInitialBooleanRequestLimit() {
  if (!ENABLED) {
    return
  }
  if (
    uploadSession.initialBooleanStarted &&
    uploadSession.initialBooleanRequests > 1 &&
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
      },
    )
  }
}

export function logMeshCounts({ uploadedTriangles, finalTriangles }) {
  if (!ENABLED) {
    return
  }
  console.info('[perf] mesh counts', {
    uploadedTriangles,
    finalTriangles,
  })
}

export function logMainThreadPrepStages(stages) {
  if (!ENABLED) {
    return
  }
  console.info('[perf] main-thread prep (ms)', stages)
}
