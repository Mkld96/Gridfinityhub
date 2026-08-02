const loggedEvents = new Set()

function logOnce(key, label, payload) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  if (loggedEvents.has(key)) {
    return
  }
  loggedEvents.add(key)
  console.info(label, payload)
}

export function logCutoutResultDiscarded({
  requestId,
  resultFingerprint,
  currentFingerprint,
  reason,
}) {
  logOnce(
    `cutout-discarded:${requestId}:${reason}:${currentFingerprint}`,
    '[cutout-result-discarded]',
    {
      requestId,
      resultFingerprint,
      currentFingerprint,
      reason,
    },
  )
}

export function logHistoryCutoutSync({
  objectId,
  historyDirection,
  guideTransform,
  authoritativeTransform,
  previousFingerprint,
  restoredFingerprint,
  fingerprintsDiffer,
}) {
  logOnce(
    `history-cutout-sync:${historyDirection}:${objectId}:${restoredFingerprint}`,
    '[history-cutout-sync]',
    {
      objectId,
      historyDirection,
      guideTransform,
      authoritativeTransform,
      previousFingerprint,
      restoredFingerprint,
      fingerprintsDiffer,
    },
  )
}

export function logHistoryCutoutRegeneration({
  direction,
  objectId,
  fingerprint,
  requestId,
  reusedCache,
  oldResultHidden,
  completed,
}) {
  logOnce(
    `history-cutout-regen:${direction}:${objectId}:${fingerprint}:${completed}`,
    '[history-cutout-regeneration]',
    {
      direction,
      objectId,
      fingerprint,
      requestId,
      reusedCache,
      oldResultHidden,
      completed,
    },
  )
}

export function resetCutoutHistoryDiagnosticsForTests() {
  loggedEvents.clear()
}
