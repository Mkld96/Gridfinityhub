import { formatBooleanCutoutFailure } from './formatBooleanCutoutFailure.js'

/**
 * @deprecated Prefer formatBooleanCutoutFailure for UI; kept for worker/logging strings.
 */
export function formatManifoldError(error, diagnostics) {
  const formatted = formatBooleanCutoutFailure(error, diagnostics)
  const parts = [formatted.primary]
  if (formatted.guidance) {
    parts.push(formatted.guidance)
  }
  if (formatted.technicalDetails) {
    parts.push(formatted.technicalDetails)
  }
  return parts.join(' ')
}
