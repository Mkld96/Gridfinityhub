const ENABLED = import.meta.env?.DEV === true

/** @type {Set<string>} */
const loggedEntryFlowKeys = new Set()

/** @type {Set<string>} */
const loggedPopupCutoutCheckKeys = new Set()

function stableKey(parts) {
  return parts.filter((part) => part != null).join(':')
}

export function resetUploadEntryFlowDiagnostics() {
  loggedEntryFlowKeys.clear()
  loggedPopupCutoutCheckKeys.clear()
}

export function logUploadEntryFlow(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([
    payload.uploadSessionId,
    payload.entryPoint,
    payload.objectId,
    payload.scheduleAccepted,
    payload.requestId,
  ])
  if (loggedEntryFlowKeys.has(key)) {
    return
  }
  loggedEntryFlowKeys.add(key)

  console.info('[upload-entry-flow]', payload)
}

export function logPopupInitialCutoutCheck(payload) {
  if (!ENABLED) {
    return
  }

  const key = stableKey([payload.uploadSessionId, payload.requestId])
  if (loggedPopupCutoutCheckKeys.has(key)) {
    return
  }
  loggedPopupCutoutCheckKeys.add(key)

  console.info('[popup-initial-cutout-check]', payload)
}
