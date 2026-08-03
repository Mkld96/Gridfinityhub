import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import {
  getLastAppliedCameraFitKey,
  markCameraFitApplied,
  resetCameraFitStateForTests,
  shouldApplyCameraFit,
} from './cameraFitState.js'

describe('cameraFitState', () => {
  beforeEach(() => {
    resetCameraFitStateForTests()
  })

  it('applies camera fit only when fitKey changes', () => {
    assert.equal(shouldApplyCameraFit(null), false)
    assert.equal(shouldApplyCameraFit(1), true)
    markCameraFitApplied(1)
    assert.equal(shouldApplyCameraFit(1), false)
    assert.equal(shouldApplyCameraFit(2), true)
  })

  it('survives remount semantics by keeping module-level last fit key', () => {
    markCameraFitApplied(3)
    assert.equal(getLastAppliedCameraFitKey(), 3)
    assert.equal(shouldApplyCameraFit(3), false)
  })
})
