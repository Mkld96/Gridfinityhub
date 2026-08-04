const ENABLED = import.meta.env?.DEV === true

/** @type {Set<string>} */
const loggedInspectionKeys = new Set()

/** @type {Set<string>} */
const loggedNoOpKeys = new Set()

/** @type {Set<string>} */
const loggedMovedInputKeys = new Set()

/** @type {Set<string>} */
const loggedTransformMatchKeys = new Set()

/** @type {Set<string>} */
const loggedInitialNoOpKeys = new Set()

/** @type {Set<string>} */
const loggedFieldDiffKeys = new Set()

function stableKey(parts) {
  return parts.filter((part) => part != null).join(':')
}

export function resetBooleanSubtractionDiagnostics() {
  loggedInspectionKeys.clear()
  loggedNoOpKeys.clear()
  loggedMovedInputKeys.clear()
  loggedTransformMatchKeys.clear()
  loggedInitialNoOpKeys.clear()
  loggedFieldDiffKeys.clear()
}

export function logBooleanSubtractionInspection(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([
    payload.uploadSessionId,
    payload.requestId,
    payload.trigger,
  ])
  if (loggedInspectionKeys.has(key)) {
    return
  }
  loggedInspectionKeys.add(key)

  console.info('[boolean-subtraction-inspection]', payload)
}

export function logBooleanSubtractionNoOp(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([payload.uploadSessionId, payload.requestId, payload.reason])
  if (loggedNoOpKeys.has(key)) {
    return
  }
  loggedNoOpKeys.add(key)

  console.info('[boolean-subtraction-no-op]', payload)
}

export function logInitialVsMovedCutout(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([
    payload.uploadSessionId,
    payload.phase,
    payload.requestId,
    payload.fingerprint,
  ])
  if (loggedMovedInputKeys.has(key)) {
    return
  }
  loggedMovedInputKeys.add(key)

  console.info('[initial-vs-moved-cutout]', payload)
}

/** @deprecated Use logInitialVsMovedCutout */
export function logInitialVsMovedBooleanInput(payload) {
  logInitialVsMovedCutout(payload)
}

export function logInitialVsMovedCutoutFieldDiff(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([
    payload.uploadSessionId,
    payload.requestId,
    'field-diff',
  ])
  if (loggedFieldDiffKeys.has(key)) {
    return
  }
  loggedFieldDiffKeys.add(key)

  console.info('[initial-vs-moved-cutout-field-diff]', payload)
}

export function logInitialCutoutNoOp(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([payload.uploadSessionId, payload.requestId, 'initial-no-op'])
  if (loggedInitialNoOpKeys.has(key)) {
    return
  }
  loggedInitialNoOpKeys.add(key)

  console.info('[initial-cutout-no-op]', payload)
}

export function logGuideCutterTransformMatch(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([payload.uploadSessionId, payload.objectId, payload.requestId])
  if (loggedTransformMatchKeys.has(key)) {
    return
  }
  loggedTransformMatchKeys.add(key)

  console.info('[guide-cutter-transform-match]', payload)
}
