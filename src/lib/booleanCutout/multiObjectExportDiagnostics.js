const loggedExportStarts = new Set()
const loggedExportCompletes = new Set()
const loggedExportCutters = new Set()

export function logMultiExportStart(snapshot) {
  if (import.meta.env?.DEV !== true || !snapshot) {
    return
  }

  const key = snapshot.fingerprint
  if (loggedExportStarts.has(key)) {
    return
  }
  loggedExportStarts.add(key)

  console.info('[multi-export-start]', {
    enabledObjectCount: snapshot.enabledObjectCount,
    objectIds: snapshot.objectIds,
    blankFingerprint: snapshot.blankFingerprint,
  })
}

export function logMultiExportCutter({
  objectId,
  sourceTriangleCount,
  preparedTriangleCount,
  preparationMs,
  status,
}) {
  if (import.meta.env?.DEV !== true || !objectId) {
    return
  }

  const key = `${objectId}:${status}:${preparedTriangleCount ?? 0}`
  if (loggedExportCutters.has(key)) {
    return
  }
  loggedExportCutters.add(key)

  console.info('[multi-export-cutter]', {
    objectId,
    sourceTriangleCount,
    preparedTriangleCount,
    preparationMs,
    status,
  })
}

export function logMultiExportComplete({
  exportKey,
  cutterCount,
  totalMs,
  outputTriangleCount,
  outputByteLength,
}) {
  if (import.meta.env?.DEV !== true || !exportKey) {
    return
  }

  if (loggedExportCompletes.has(exportKey)) {
    return
  }
  loggedExportCompletes.add(exportKey)

  console.info('[multi-export-complete]', {
    cutterCount,
    totalMs,
    outputTriangleCount,
    outputByteLength,
  })
}

export function resetMultiObjectExportDiagnosticsForTests() {
  loggedExportStarts.clear()
  loggedExportCompletes.clear()
  loggedExportCutters.clear()
}
