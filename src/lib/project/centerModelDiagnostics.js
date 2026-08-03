import { diagnosticsEnabled } from '../diagnostics/gridfinityDiagnostics.js'

const loggedCenterModelEvents = new Set()

function logCenterModelOnce(key, label, payload) {
  if (!import.meta.env?.DEV) {
    return
  }
  if (loggedCenterModelEvents.has(key)) {
    return
  }
  loggedCenterModelEvents.add(key)
  console.info(label, payload)
}

export function logCenterModelCommit(payload) {
  logCenterModelOnce(
    `commit:${payload.objectId}:${payload.fingerprintAfter}`,
    '[center-model-commit]',
    payload,
  )
}

export function logCenterModelFingerprint(payload) {
  logCenterModelOnce(
    `fingerprint:${payload.objectId}:${payload.fingerprintAfter}`,
    '[center-model-fingerprint]',
    payload,
  )
}

export function logCenterModelSchedule(payload) {
  logCenterModelOnce(
    `schedule:${payload.objectId}:${payload.fingerprint}`,
    '[center-model-schedule]',
    payload,
  )
}

export function logCenterModelDebounce(payload) {
  const phase = payload.fired
    ? 'fired'
    : payload.cancelled
      ? 'cancelled'
      : 'scheduled'
  logCenterModelOnce(
    `debounce:${payload.objectId}:${payload.fingerprint}:${phase}`,
    '[center-model-debounce]',
    payload,
  )
}

export function logCenterModelResult(payload) {
  logCenterModelOnce(
    `result:${payload.requestId}:${payload.resultFingerprint}:${payload.accepted}`,
    '[center-model-result]',
    payload,
  )
}

export function logCenterModelRegeneration(payload) {
  logCenterModelOnce(
    `regen:${payload.objectId}:${payload.fingerprint}:${payload.requestId}`,
    '[center-model-regeneration]',
    payload,
  )
}

/** @internal Test helper */
export function resetCenterModelDiagnosticsForTests() {
  loggedCenterModelEvents.clear()
}

export function isCenterModelDiagnosticsEnabled() {
  return diagnosticsEnabled || import.meta.env?.DEV
}
