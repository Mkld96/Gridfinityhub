/**
 * Gates the first post-upload exact boolean until sibling React effects and one
 * layout frame have applied finalized gridfinity settings and placement.
 */
export function createUploadBooleanReadiness() {
  return {
    session: 0,
    settingsMerged: false,
    layoutSettled: false,
  }
}

export function beginUploadBooleanReadiness(state) {
  state.session += 1
  state.settingsMerged = false
  state.layoutSettled = false
  return state.session
}

export function markUploadSettingsMerged(state) {
  state.settingsMerged = true
}

export function markUploadLayoutSettled(state) {
  state.layoutSettled = true
}

export function isUploadBooleanReady(state) {
  return Boolean(state?.settingsMerged && state?.layoutSettled)
}

export function resetUploadBooleanReadiness(state) {
  state.settingsMerged = false
  state.layoutSettled = false
}
