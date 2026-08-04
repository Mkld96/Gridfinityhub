/**
 * Gates the first post-upload exact boolean until sibling React effects and one
 * layout frame have applied finalized gridfinity settings and placement.
 */

export function computeUploadReadinessState(readiness) {
  const settingsMerged = Boolean(readiness?.settingsMerged)
  const layoutSettled = Boolean(readiness?.layoutSettled)
  if (!settingsMerged && !layoutSettled) {
    return 'awaiting-settings'
  }
  if (settingsMerged && !layoutSettled) {
    return 'awaiting-layout'
  }
  if (settingsMerged && layoutSettled) {
    return 'layout-ready'
  }
  return 'awaiting-settings'
}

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
  return state.session
}

export function markUploadSettingsMerged(state, _extras = {}) {
  state.settingsMerged = true
}

export function markUploadLayoutSettled(state, _extras = {}) {
  state.layoutSettled = true
}

export function isUploadBooleanReady(state) {
  return Boolean(state?.settingsMerged && state?.layoutSettled)
}

export function resetUploadBooleanReadiness(state) {
  state.settingsMerged = false
  state.layoutSettled = false
}
