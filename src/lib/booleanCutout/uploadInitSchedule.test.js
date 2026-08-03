import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  consumeFirstUploadSchedule,
  createUploadInitScheduleState,
  markFirstUploadScheduleQueued,
  markUploadInitReady,
  shouldQueueFirstUploadSchedule,
} from './uploadInitSchedule.js'

describe('uploadInitSchedule', () => {
  it('queues only one deferred first-upload schedule', () => {
    const state = createUploadInitScheduleState()
    markUploadInitReady(state)
    assert.equal(shouldQueueFirstUploadSchedule(state), true)
    markFirstUploadScheduleQueued(state)
    assert.equal(shouldQueueFirstUploadSchedule(state), false)
    assert.equal(consumeFirstUploadSchedule(state), true)
    assert.equal(consumeFirstUploadSchedule(state), false)
    assert.equal(shouldQueueFirstUploadSchedule(state), false)
  })
})
