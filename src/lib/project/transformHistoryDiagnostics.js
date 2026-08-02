const loggedEvents = new Set()

function logDeduped(key, label, payload) {
  if (import.meta.env?.DEV !== true) {
    return
  }
  if (loggedEvents.has(key)) {
    return
  }
  loggedEvents.add(key)
  console.info(label, payload)
}

export function logHistoryTransformStart({ objectId, startTransform }) {
  logDeduped(
    `transform-start:${objectId}`,
    '[history-transform-start]',
    {
      objectId,
      startTransform,
    },
  )
}

export function logHistoryTransformLive({ objectId, finalTransform }) {
  logDeduped(
    `transform-live:${objectId}:${JSON.stringify(finalTransform)}`,
    '[history-transform-live]',
    {
      objectId,
      finalTransform,
    },
  )
}

export function logHistoryTransformCommit({
  objectId,
  changed,
  historyIndex,
}) {
  logDeduped(
    `transform-commit:${objectId}:${changed}:${historyIndex}`,
    '[history-transform-commit]',
    {
      objectId,
      changed,
      historyIndex,
    },
  )
}

export function logHistoryTransformApply({ direction, objectId, transform }) {
  logDeduped(
    `transform-apply:${direction}:${objectId}`,
    '[history-transform-apply]',
    {
      direction,
      objectId,
      transform,
    },
  )
}

export function resetTransformHistoryDiagnosticsForTests() {
  loggedEvents.clear()
}
