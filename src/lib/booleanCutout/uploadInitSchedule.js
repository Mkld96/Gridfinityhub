/**
 * Defers the first post-upload exact schedule until after sibling React effects
 * (e.g. gridfinity settings merge) have updated the generation fingerprint.
 */
export function createUploadInitScheduleState() {
  return {
    pendingFirstUpload: false,
    firstUploadQueuePending: false,
  }
}

export function markUploadInitReady(state) {
  state.pendingFirstUpload = true
}

export function shouldQueueFirstUploadSchedule(state) {
  return state.pendingFirstUpload && !state.firstUploadQueuePending
}

export function markFirstUploadScheduleQueued(state) {
  state.firstUploadQueuePending = true
}

export function consumeFirstUploadSchedule(state) {
  state.firstUploadQueuePending = false
  if (!state.pendingFirstUpload) {
    return false
  }
  state.pendingFirstUpload = false
  return true
}
