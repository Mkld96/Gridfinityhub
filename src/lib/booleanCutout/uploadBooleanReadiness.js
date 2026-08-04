/**
 * Gates the first post-upload exact boolean until sibling React effects and one
 * layout frame have applied finalized gridfinity settings and placement.
 */
import { logUploadReadinessTransition } from './uploadCutoutLifecycleDiagnostics.js'

export function createUploadBooleanReadiness() {
  return {
    session: 0,
    settingsMerged: false,
    layoutSettled: false,
  }
}

export function beginUploadBooleanReadiness(state, extras = {}) {
  state.session += 1
  state.settingsMerged = false
  state.layoutSettled = false
  logUploadReadinessTransition({
    readiness: state,
    extras,
    trigger: 'upload-started',
  })
  return state.session
}

export function markUploadSettingsMerged(state, extras = {}) {
  state.settingsMerged = true
  logUploadReadinessTransition({
    readiness: state,
    extras,
    trigger: 'settings-merged',
  })
}

export function markUploadLayoutSettled(state, extras = {}) {
  state.layoutSettled = true
  logUploadReadinessTransition({
    readiness: state,
    extras,
    trigger: 'layout-settled',
  })
}

export function isUploadBooleanReady(state) {
  return Boolean(state?.settingsMerged && state?.layoutSettled)
}

export function resetUploadBooleanReadiness(state) {
  state.settingsMerged = false
  state.layoutSettled = false
}
