const ENABLED = import.meta.env?.DEV === true

/** @type {Record<string, number>} */
const counters = {
  appRenderCount: 0,
  workspaceRenderCount: 0,
  binRenderCount: 0,
  binMountCount: 0,
  blankBuildCount: 0,
  booleanRequestCount: 0,
  displayCutterGeometryBuildCount: 0,
  singleObjectScheduleCount: 0,
  interactionScheduleCount: 0,
  interactionBooleanRequestCount: 0,
  geometrySwapCount: 0,
  dragStateCommitCount: 0,
}

/** @type {Record<string, number>} */
const sessionBaselines = {}

/** @type {null | {
 *   interactionEndedAt: number,
 *   scheduledAt: number | null,
 *   workerStartedAt: number | null,
 *   workerEndedAt: number | null,
 *   bufferGeometryAt: number | null,
 *   visibleExactAt: number | null,
 * }} */
let interactionRegenerationSession = null

export function isEditorRenderPerfEnabled() {
  return ENABLED
}

export function recordAppRender() {
  if (!ENABLED) {
    return
  }
  counters.appRenderCount += 1
}

export function recordWorkspaceRender() {
  if (!ENABLED) {
    return
  }
  counters.workspaceRenderCount += 1
}

export function recordBinRender() {
  if (!ENABLED) {
    return
  }
  counters.binRenderCount += 1
}

export function recordBinMount() {
  if (!ENABLED) {
    return
  }
  counters.binMountCount += 1
}

export function recordBlankBuild() {
  if (!ENABLED) {
    return
  }
  counters.blankBuildCount += 1
}

export function recordDisplayCutterGeometryBuild() {
  if (!ENABLED) {
    return
  }
  counters.displayCutterGeometryBuildCount += 1
}

export function recordSingleObjectSchedule() {
  if (!ENABLED) {
    return
  }
  counters.singleObjectScheduleCount += 1
}

export function beginInteractionRegenerationSession() {
  if (!ENABLED) {
    return
  }
  counters.interactionScheduleCount = 0
  counters.interactionBooleanRequestCount = 0
  interactionRegenerationSession = {
    interactionEndedAt: performance.now(),
    scheduledAt: null,
    workerStartedAt: null,
    workerEndedAt: null,
    bufferGeometryAt: null,
    visibleExactAt: null,
  }
}

export function recordInteractionSchedule() {
  if (!ENABLED) {
    return
  }
  counters.interactionScheduleCount += 1
  if (interactionRegenerationSession) {
    interactionRegenerationSession.scheduledAt ??= performance.now()
  }
}

export function recordInteractionBooleanRequestStart() {
  if (!ENABLED) {
    return
  }
  counters.interactionBooleanRequestCount += 1
  if (interactionRegenerationSession) {
    interactionRegenerationSession.workerStartedAt ??= performance.now()
  }
}

export function recordInteractionWorkerComplete() {
  if (!ENABLED || !interactionRegenerationSession) {
    return
  }
  interactionRegenerationSession.workerEndedAt = performance.now()
}

export function recordInteractionBufferGeometryApplied() {
  if (!ENABLED || !interactionRegenerationSession) {
    return
  }
  interactionRegenerationSession.bufferGeometryAt = performance.now()
}

export function recordInteractionExactVisible() {
  if (!ENABLED || !interactionRegenerationSession) {
    return
  }
  interactionRegenerationSession.visibleExactAt = performance.now()
}

export function logInteractionRegenerationTimings() {
  if (!import.meta.env.DEV || !interactionRegenerationSession) {
    return
  }

  const session = interactionRegenerationSession
  const endedAt = session.interactionEndedAt
  const scheduledAt = session.scheduledAt
  const workerStartedAt = session.workerStartedAt
  const workerEndedAt = session.workerEndedAt
  const visibleExactAt = session.visibleExactAt ?? session.bufferGeometryAt

  const timings = {
    sessionScheduleCount: counters.singleObjectScheduleCount,
    interactionScheduleCount: counters.interactionScheduleCount,
    interactionBooleanRequestCount: counters.interactionBooleanRequestCount,
    displayProxyBuildCount: counters.displayCutterGeometryBuildCount,
    interactionEndToScheduleMs:
      scheduledAt == null ? null : Math.round(scheduledAt - endedAt),
    scheduleToWorkerStartMs:
      scheduledAt == null || workerStartedAt == null
        ? null
        : Math.round(workerStartedAt - scheduledAt),
    workerDurationMs:
      workerStartedAt == null || workerEndedAt == null
        ? null
        : Math.round(workerEndedAt - workerStartedAt),
    bufferGeometryMs:
      workerEndedAt == null || session.bufferGeometryAt == null
        ? null
        : Math.round(session.bufferGeometryAt - workerEndedAt),
    interactionEndToVisibleExactMs:
      visibleExactAt == null ? null : Math.round(visibleExactAt - endedAt),
  }

  console.info('[single-object-regeneration]', timings)
  interactionRegenerationSession = null
  return timings
}

export function logSingleObjectRegeneration({
  sessionScheduleCount = 0,
  interactionScheduleCount = 0,
  booleanRequestCount = 0,
  interactionBooleanRequestCount = 0,
  debounceMs = 0,
  displayProxyBuildCount = 0,
} = {}) {
  if (!import.meta.env.DEV) {
    return
  }
  console.info('[single-object-regeneration]', {
    sessionScheduleCount,
    interactionScheduleCount,
    booleanRequestCount,
    interactionBooleanRequestCount,
    debounceMs,
    displayProxyBuildCount,
  })
}

export function recordGeometrySwap() {
  if (!ENABLED) {
    return
  }
  counters.geometrySwapCount += 1
}

export function recordDragStateCommit() {
  if (!ENABLED) {
    return
  }
  counters.dragStateCommitCount += 1
}

export function syncBooleanRequestCount(count) {
  if (!ENABLED) {
    return
  }
  counters.booleanRequestCount = count
}

export function beginEditorRenderPerfSession(label = 'session') {
  if (!ENABLED) {
    return
  }
  sessionBaselines[label] = { ...counters }
}

export function logEditorRenderPerfDelta(label = 'session', extra = {}) {
  if (!ENABLED) {
    return
  }
  const baseline = sessionBaselines[label] ?? counters
  const delta = Object.fromEntries(
    Object.keys(counters).map((key) => [key, counters[key] - (baseline[key] ?? 0)]),
  )
  console.info('[editor-render-perf]', { label, delta, totals: { ...counters }, ...extra })
  return delta
}

export function getEditorRenderPerfCounters() {
  return { ...counters }
}

export function resetEditorRenderPerfCounters() {
  for (const key of Object.keys(counters)) {
    counters[key] = 0
  }
  for (const key of Object.keys(sessionBaselines)) {
    delete sessionBaselines[key]
  }
  interactionRegenerationSession = null
}
