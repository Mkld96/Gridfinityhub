export function hasCompletedCutoutForFingerprint(
  fingerprint,
  { storedFingerprint, authoritativeGeometry },
) {
  return Boolean(
    fingerprint &&
      storedFingerprint === fingerprint &&
      authoritativeGeometry,
  )
}

export function isLiveActiveRequest(fingerprint, { activeFingerprint, activeRequestId }) {
  return (
    activeFingerprint != null &&
    activeRequestId != null &&
    activeFingerprint === fingerprint
  )
}

/**
 * Active fingerprint without a live request id and without a completed cutout
 * is stale bookkeeping from an abandoned schedule/apply path.
 */
export function shouldRecoverStaleActiveFingerprint({
  activeFingerprint,
  activeRequestId,
  storedFingerprint,
  authoritativeGeometry,
}) {
  if (activeFingerprint == null) {
    return false
  }
  if (
    isLiveActiveRequest(activeFingerprint, {
      activeFingerprint,
      activeRequestId,
    })
  ) {
    return false
  }
  if (
    hasCompletedCutoutForFingerprint(activeFingerprint, {
      storedFingerprint,
      authoritativeGeometry,
    })
  ) {
    return false
  }
  return true
}
