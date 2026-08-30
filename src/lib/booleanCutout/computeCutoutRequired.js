import { isCutoutRequiredFromJobInput } from './cutoutOverlapSummary.js'
import { buildBooleanCutoutJobInput } from './runBooleanCutoutJob.js'

/**
 * Authoritative pre-boolean overlap check from current transforms and bin settings.
 * Returns true when cutters cannot be built (conservative — do not hide errors).
 */
export function computeCutoutRequired(jobParams) {
  try {
    const jobInput = buildBooleanCutoutJobInput(jobParams)
    return isCutoutRequiredFromJobInput(jobInput)
  } catch {
    return true
  }
}
