import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  beginUploadBooleanReadiness,
  computeUploadReadinessState,
  createUploadBooleanReadiness,
  isUploadBooleanReady,
  markUploadLayoutSettled,
  markUploadSettingsMerged,
} from './uploadBooleanReadiness.js'

describe('uploadBooleanReadiness', () => {
  it('requires settings merge and layout settle before boolean scheduling', () => {
    const state = createUploadBooleanReadiness()
    beginUploadBooleanReadiness(state)
    assert.equal(isUploadBooleanReady(state), false)

    markUploadSettingsMerged(state)
    assert.equal(isUploadBooleanReady(state), false)

    markUploadLayoutSettled(state)
    assert.equal(isUploadBooleanReady(state), true)
  })

  it('resets readiness flags when a new upload session begins', () => {
    const state = createUploadBooleanReadiness()
    markUploadSettingsMerged(state)
    markUploadLayoutSettled(state)
    assert.equal(isUploadBooleanReady(state), true)

    beginUploadBooleanReadiness(state)
    assert.equal(isUploadBooleanReady(state), false)
    assert.equal(state.session, 1)
  })

  it('reports layout-ready only for merged settings and settled layout', () => {
    assert.equal(
      computeUploadReadinessState({
        settingsMerged: true,
        layoutSettled: true,
      }),
      'layout-ready',
    )
    assert.equal(
      computeUploadReadinessState({
        settingsMerged: true,
        layoutSettled: false,
      }),
      'awaiting-layout',
    )
  })
})
