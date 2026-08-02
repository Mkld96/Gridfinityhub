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

export function logHistoryPush({ undoDepth, redoDepth }) {
  logOnce(`push:${undoDepth}:${redoDepth}`, '[history-push]', {
    undoDepth,
    redoDepth,
  })
}

export function logHistoryUndo({ undoDepth, redoDepth }) {
  logOnce(`undo:${undoDepth}:${redoDepth}`, '[history-undo]', {
    undoDepth,
    redoDepth,
  })
}

export function logHistoryRedo({ undoDepth, redoDepth }) {
  logOnce(`redo:${undoDepth}:${redoDepth}`, '[history-redo]', {
    undoDepth,
    redoDepth,
  })
}

export function logHistoryTransactionStart() {
  logOnce('transaction-start', '[history-transaction-start]', {})
}

export function logHistoryTransactionCommit({ undoDepth }) {
  logOnce(`transaction-commit:${undoDepth}`, '[history-transaction-commit]', {
    undoDepth,
  })
}

export function resetHistoryDiagnosticsForTests() {
  loggedEvents.clear()
}
