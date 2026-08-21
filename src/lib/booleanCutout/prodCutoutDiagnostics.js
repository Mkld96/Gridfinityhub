/**
 * Production-safe cutout failure logging (not gated on import.meta.env.DEV).
 */

/**
 * @param {object} payload
 * @param {number | null | undefined} payload.requestId
 * @param {string} payload.stage
 * @param {Error | unknown} [payload.error]
 * @param {string | null | undefined} [payload.errorName]
 * @param {string | null | undefined} [payload.errorMessage]
 */
export function logProdCutoutFailed({
  requestId,
  stage,
  error = null,
  errorName = null,
  errorMessage = null,
}) {
  console.error('[prod-cutout-failed]', {
    requestId: requestId ?? null,
    stage,
    errorName:
      errorName ??
      (error instanceof Error ? error.name : error?.name ?? null),
    errorMessage:
      errorMessage ??
      (error instanceof Error
        ? error.message
        : error != null
          ? String(error)
          : null),
  })
}
