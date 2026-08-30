/** @typedef {'job-received' | 'wasm-ready' | 'blank-build-start' | 'blank-build-complete' | 'cutter-build-start' | 'cutter-build-complete' | 'intersection-start' | 'intersection-complete' | 'subtraction-start' | 'subtraction-complete' | 'mesh-extraction-complete' | 'response-posted' | 'main-thread-prep' | 'overlap-check' | 'result-validation' | 'geometry-conversion'} BooleanJobStage */

/** @typedef {'blank-only' | 'cutout'} BooleanWorkerJobKind */

/**
 * @typedef {object} SubtractionInspection
 * @property {number | null} [requestId]
 * @property {number} blankVolume
 * @property {number} cutterVolume
 * @property {number} intersectionVolume
 * @property {number} resultVolume
 * @property {number} removedVolume
 * @property {object | null} blankBounds
 * @property {object | null} cutterBounds
 * @property {boolean} boundsOverlap
 * @property {number} blankTriangleCount
 * @property {number} cutterTriangleCount
 * @property {number} resultTriangleCount
 */

/**
 * @typedef {object} BooleanWorkerSuccessResponse
 * @property {number} id
 * @property {'blank-only' | 'cutout'} jobKind
 * @property {true} ok
 * @property {object} mesh
 * @property {object | null} [blankDiagnostics]
 * @property {SubtractionInspection | null} [subtractionInspection]
 * @property {object} [workerTimings]
 */

/**
 * @param {object} payload
 * @param {number | null | undefined} payload.requestId
 * @param {BooleanJobStage | string} payload.stage
 * @param {boolean} [payload.success]
 * @param {string | null} [payload.errorName]
 * @param {string | null} [payload.errorMessage]
 */
/**
 * @param {object} payload
 * @param {number | null | undefined} payload.requestId
 * @param {BooleanWorkerJobKind} payload.jobKind
 * @param {boolean} payload.hasSubtractionInspection
 * @param {string[]} payload.subtractionInspectionKeys
 * @param {string[]} payload.responseKeys
 */
export function logBooleanWorkerResponseOutgoing({
  requestId = null,
  jobKind,
  hasSubtractionInspection,
  subtractionInspectionKeys,
  responseKeys,
}) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.info('[boolean-worker-response-outgoing]', {
    requestId: requestId ?? null,
    jobKind,
    hasSubtractionInspection,
    subtractionInspectionKeys,
    responseKeys,
  })
}

/**
 * @param {object} payload
 * @param {number | null | undefined} payload.requestId
 * @param {number} payload.workerJobId
 * @param {BooleanWorkerJobKind} payload.expectedJobKind
 * @param {boolean} payload.hasSubtractionInspection
 * @param {string[]} payload.responseKeys
 */
export function logBooleanWorkerResponseIncoming({
  requestId = null,
  workerJobId,
  expectedJobKind,
  hasSubtractionInspection,
  responseKeys,
}) {
  if (!import.meta.env?.DEV) {
    return
  }
  console.info('[boolean-worker-response-incoming]', {
    requestId: requestId ?? null,
    workerJobId,
    expectedJobKind,
    hasSubtractionInspection,
    responseKeys,
  })
}

export function logBooleanWorkerStage({
  requestId,
  stage,
  success = true,
  errorName = null,
  errorMessage = null,
}) {
  console.info('[boolean-worker-stage]', {
    requestId: requestId ?? null,
    stage,
    success,
    errorName,
    errorMessage,
  })
}

/**
 * @param {Error | unknown} error
 * @returns {string | null}
 */
export function extractStackTop(error) {
  if (!(error instanceof Error) || !error.stack) {
    return null
  }
  const lines = error.stack.split('\n').map((line) => line.trim())
  return lines.find((line) => line.startsWith('at ')) ?? lines[1] ?? null
}

/**
 * @param {ErrorEvent | Event} event
 * @returns {{
 *   message: string | null,
 *   filename: string | null,
 *   lineno: number | null,
 *   colno: number | null,
 *   errorName: string | null,
 *   errorMessage: string | null,
 *   stackTop: string | null,
 * }}
 */
export function formatWorkerErrorEvent(event) {
  const error = event?.error ?? null
  return {
    message: event?.message ?? null,
    filename: event?.filename ?? null,
    lineno: typeof event?.lineno === 'number' ? event.lineno : null,
    colno: typeof event?.colno === 'number' ? event.colno : null,
    errorName: error?.name ?? null,
    errorMessage: error?.message ?? null,
    stackTop: error ? extractStackTop(error) : null,
  }
}

/**
 * @param {ErrorEvent | Event} event
 * @param {string} label
 */
export function logWorkerRuntimeError(event, label) {
  console.error(`[${label}]`, formatWorkerErrorEvent(event))
}

/**
 * @param {ErrorEvent | Event} event
 */
export function logGridfinityBlankWorkerError(event) {
  logWorkerRuntimeError(event, 'gridfinity-blank-worker-error')
}

/**
 * @param {object} payload
 * @param {number | null | undefined} payload.requestId
 * @param {string | null | undefined} payload.trigger
 * @param {BooleanJobStage | string} payload.stage
 * @param {Error | unknown} [payload.error]
 * @param {string | null | undefined} payload.errorName
 * @param {string | null | undefined} payload.errorMessage
 * @param {string | null | undefined} payload.stackTop
 * @param {string | null | undefined} payload.blankCacheKey
 * @param {string | null | undefined} payload.objectId
 */
export function logBooleanJobFailed({
  requestId,
  trigger = null,
  stage,
  error = null,
  errorName = null,
  errorMessage = null,
  stackTop = null,
  blankCacheKey = null,
  objectId = null,
}) {
  const resolvedName =
    errorName ??
    (error instanceof Error ? error.name : error?.name ?? null)
  const resolvedMessage =
    errorMessage ??
    (error instanceof Error
      ? error.message
      : error != null
        ? String(error)
        : null)
  const resolvedStack =
    stackTop ?? (error ? extractStackTop(error) : null)

  console.error('[boolean-job-failed]', {
    requestId: requestId ?? null,
    trigger: trigger ?? null,
    stage,
    errorName: resolvedName,
    errorMessage: resolvedMessage,
    errorCode: error?.code ?? null,
    boundaryDiagnostics: error?.boundaryDiagnostics ?? null,
    stackTop: resolvedStack,
    blankCacheKey: blankCacheKey ?? null,
    objectId: objectId ?? null,
  })
}
