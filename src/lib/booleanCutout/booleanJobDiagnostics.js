/** @typedef {'job-received' | 'wasm-ready' | 'blank-build-start' | 'blank-build-complete' | 'cutter-build-start' | 'cutter-build-complete' | 'intersection-start' | 'intersection-complete' | 'subtraction-start' | 'subtraction-complete' | 'mesh-extraction-complete' | 'response-posted' | 'main-thread-prep' | 'overlap-check' | 'result-validation' | 'geometry-conversion'} BooleanJobStage */

/**
 * @param {object} payload
 * @param {number | null | undefined} payload.requestId
 * @param {BooleanJobStage | string} payload.stage
 * @param {boolean} [payload.success]
 * @param {string | null} [payload.errorName]
 * @param {string | null} [payload.errorMessage]
 */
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
    stackTop: resolvedStack,
    blankCacheKey: blankCacheKey ?? null,
    objectId: objectId ?? null,
  })
}
