import { isBooleanCutoutResultStale } from '../lib/booleanCutout/booleanCutoutGenerationFingerprint.js'
import { getCutoutObjectsSignature } from '../lib/cutoutObjects/cutoutObjectState.js'

/**
 * Whether the current generation fingerprint differs from the last completed cutout.
 */
export function computeIsCutoutStale({
  cutoutObjects,
  generationFingerprint,
  storedFingerprint,
  hasAuthoritativeGeometry,
  cutoutRequired = true,
}) {
  if (!cutoutRequired) {
    return false
  }
  if (!cutoutObjects?.length || !generationFingerprint) {
    return false
  }
  if (!storedFingerprint || !hasAuthoritativeGeometry) {
    return true
  }
  return isBooleanCutoutResultStale(storedFingerprint, generationFingerprint)
}

export function computeCutoutNeedsUpdate({
  isCutoutStale,
  cutoutRequired = true,
}) {
  if (!cutoutRequired) {
    return false
  }
  return Boolean(isCutoutStale)
}

/**
 * Whether the displayed boolean cutout matches the current object session and fingerprint.
 */
export function computeHasValidCutoutResult({
  booleanCutoutRenderGeometry,
  cutoutSessionKey,
  cutoutObjects,
  isCutoutStale,
}) {
  return (
    booleanCutoutRenderGeometry != null &&
    cutoutSessionKey != null &&
    cutoutSessionKey === getCutoutObjectsSignature(cutoutObjects) &&
    !isCutoutStale
  )
}
