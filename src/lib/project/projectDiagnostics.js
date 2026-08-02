const loggedOperations = new Set()

function logOnce(key, label, payload) {
  if (loggedOperations.has(key)) {
    return
  }
  loggedOperations.add(key)
  console.info(label, payload)
}

export function logProjectSaveStart({ objectCount, blankFingerprint }) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  logOnce(`save-start:${objectCount}:${blankFingerprint}`, '[project-save-start]', {
    objectCount,
    blankFingerprint,
  })
}

export function logProjectSaveComplete({ objectCount, totalMs, fileBytes }) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  logOnce(`save-complete:${objectCount}:${totalMs}`, '[project-save-complete]', {
    objectCount,
    totalMs,
    fileBytes,
  })
}

export function logProjectLoadStart({ objectCount, version }) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  logOnce(`load-start:${objectCount}:${version}`, '[project-load-start]', {
    objectCount,
    version,
  })
}

export function logProjectLoadObject({ objectId, index, total, status }) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  logOnce(
    `load-object:${objectId}:${index}:${status}`,
    '[project-load-object]',
    { objectId, index, total, status },
  )
}

export function logProjectLoadComplete({ objectCount, totalMs }) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  logOnce(`load-complete:${objectCount}:${totalMs}`, '[project-load-complete]', {
    objectCount,
    totalMs,
  })
}

export function logProjectLoadFailed({ reason, objectName, objectIndex }) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  console.warn('[project-load-failed]', {
    reason,
    objectName,
    objectIndex,
  })
}

export function resetProjectDiagnosticsForTests() {
  loggedOperations.clear()
}
