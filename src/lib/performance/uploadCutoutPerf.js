const ENABLED = import.meta.env.DEV === true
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
  scheduleLog: [],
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
  uploadSession.scheduleLog = []
  marks.clear()
  perfMark('upload.session.start')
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

export function logScheduleCutout({
  trigger,
  sessionId = uploadSession.id,
  requestId,
  fingerprint = null,
  debounceMs = null,
  skipped = null,
}) {
  if (!ENABLED) {
    return
  }
  const entry = {
    trigger,
    sessionId,
    requestId,
    debounceMs,
    skipped,
    at: performance.now(),
    fingerprintPreview: fingerprint ? fingerprint.slice(0, 80) : null,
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

export function recordBooleanRequestStarted({ trigger, requestId, fingerprint }) {
  if (!ENABLED) {
    return
  }
  uploadSession.booleanRequestCount += 1
  if (trigger === 'upload-init-complete') {
    uploadSession.initialBooleanStarted = true
  }
  console.info('[perf] boolean request started', {
    count: uploadSession.booleanRequestCount,
    trigger,
    requestId,
    sessionId: uploadSession.id,
  })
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
    scheduleEvents: uploadSession.scheduleLog.length,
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
    uploadSession.booleanRequestCount > 1 &&
    uploadSession.supersededRequestCount === 0
  ) {
    console.warn(
      '[perf] assertion: initialBooleanRequestsPerUpload > 1 without superseded jobs',
      {
        booleanRequests: uploadSession.booleanRequestCount,
        scheduleLog: uploadSession.scheduleLog,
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
