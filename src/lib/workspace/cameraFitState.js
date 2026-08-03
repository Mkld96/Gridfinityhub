/**
 * Module-level camera fit key — survives FitCameraToModel remounts so undo/redo
 * and other project-state updates do not re-trigger an implicit camera fit.
 */
let lastAppliedCameraFitKey = null

export function shouldApplyCameraFit(fitKey) {
  if (fitKey == null) {
    return false
  }
  return fitKey !== lastAppliedCameraFitKey
}

export function markCameraFitApplied(fitKey) {
  lastAppliedCameraFitKey = fitKey
}

export function getLastAppliedCameraFitKey() {
  return lastAppliedCameraFitKey
}

/** @internal Test helper */
export function resetCameraFitStateForTests() {
  lastAppliedCameraFitKey = null
}
