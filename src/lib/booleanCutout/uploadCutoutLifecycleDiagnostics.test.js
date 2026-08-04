import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { computeUploadReadinessState } from './uploadCutoutLifecycleDiagnostics.js'

describe('uploadCutoutLifecycleDiagnostics readiness state', () => {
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
