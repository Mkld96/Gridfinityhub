import assert from 'node:assert/strict'
import { describe, it, afterEach } from 'node:test'
import {
  __testOnlyDisablePerf,
  __testOnlyEnablePerf,
  beginUploadPerfSession,
  classifyBooleanRequest,
  logUploadPerfSummary,
  markInitialExactScheduleAccepted,
  markInitialPhaseComplete,
  recordBooleanCacheReplay,
  recordBooleanRequestStarted,
  resetUploadPerfSessionForTests,
  shouldSkipDuplicateInitialExactSchedule,
  shouldSuppressUploadSettlingFingerprintChange,
} from './uploadCutoutPerf.js'

describe('uploadCutoutPerf', () => {
  afterEach(() => {
    __testOnlyDisablePerf()
    resetUploadPerfSessionForTests()
  })

  it('classifies upload settling fingerprint changes separately from initial', () => {
    assert.equal(
      classifyBooleanRequest('fingerprint-change', { initialPhase: 'open' }),
      'other',
    )
    assert.equal(
      classifyBooleanRequest('fingerprint-change', { initialPhase: 'pending' }),
      'other',
    )
    assert.equal(
      classifyBooleanRequest('fingerprint-change', { initialPhase: 'complete' }),
      'settings',
    )
    assert.equal(
      classifyBooleanRequest('upload-init-complete', { initialPhase: 'pending' }),
      'initial',
    )
    assert.equal(
      classifyBooleanRequest('deferred-after-interaction', { initialPhase: 'complete' }),
      'transform',
    )
    assert.equal(
      classifyBooleanRequest('history-undo', { initialPhase: 'complete' }),
      'history',
    )
    assert.equal(
      classifyBooleanRequest('fingerprint-change', {
        initialPhase: 'complete',
        isCenterModel: true,
      }),
      'center-model',
    )
  })

  it('suppresses upload-settling fingerprint schedules only before the first initial worker starts', () => {
    assert.equal(
      shouldSuppressUploadSettlingFingerprintChange('fingerprint-change', {
        initialPhase: 'open',
        uploadInitScheduleClaimed: true,
        initialBooleanStarted: false,
      }),
      true,
    )
    assert.equal(
      shouldSuppressUploadSettlingFingerprintChange('fingerprint-change', {
        initialPhase: 'open',
        uploadInitScheduleClaimed: true,
        initialBooleanStarted: true,
      }),
      false,
    )
    assert.equal(
      shouldSuppressUploadSettlingFingerprintChange('fingerprint-change', {
        initialPhase: 'pending',
        uploadInitScheduleClaimed: true,
        initialBooleanStarted: true,
      }),
      true,
    )
    assert.equal(
      shouldSuppressUploadSettlingFingerprintChange('upload-init-complete', {
        initialPhase: 'pending',
        uploadInitScheduleClaimed: true,
      }),
      false,
    )
    assert.equal(
      shouldSuppressUploadSettlingFingerprintChange('fingerprint-change', {
        initialPhase: 'complete',
        uploadInitScheduleClaimed: true,
      }),
      false,
    )
  })

  it('skips duplicate initial schedules only after the first exact result completes', () => {
    __testOnlyEnablePerf()
    beginUploadPerfSession('upload-test')

    markInitialExactScheduleAccepted('fp-a')
    assert.equal(shouldSkipDuplicateInitialExactSchedule('fp-a'), false)

    markInitialPhaseComplete('fp-a')
    assert.equal(shouldSkipDuplicateInitialExactSchedule('fp-a'), true)
    assert.equal(shouldSkipDuplicateInitialExactSchedule('fp-b'), false)
  })

  it('does not count cache replays as boolean requests', () => {
    __testOnlyEnablePerf()
    beginUploadPerfSession('upload-test')

    recordBooleanCacheReplay({
      trigger: 'fingerprint-change',
      requestId: 1,
      fingerprint: 'fp-a',
    })
    recordBooleanRequestStarted({
      trigger: 'upload-init-complete',
      requestId: 2,
      fingerprint: 'fp-a',
      acceptedSchedule: true,
      workerStarted: true,
    })

    const warn = console.warn
    let warned = false
    console.warn = (...args) => {
      if (String(args[0]).includes('initialBooleanRequestsPerUpload')) {
        warned = true
      }
    }
    try {
      logUploadPerfSummary()
    } finally {
      console.warn = warn
    }

    assert.equal(warned, false)
  })

  it('deduplicates boolean requests for the same fingerprint', () => {
    __testOnlyEnablePerf()
    beginUploadPerfSession('upload-test')

    const first = recordBooleanRequestStarted({
      trigger: 'upload-init-complete',
      requestId: 1,
      fingerprint: 'fp-a',
      acceptedSchedule: true,
      workerStarted: true,
    })
    const second = recordBooleanRequestStarted({
      trigger: 'fingerprint-change',
      requestId: 2,
      fingerprint: 'fp-a',
      acceptedSchedule: false,
      workerStarted: true,
    })

    assert.equal(first.recorded, true)
    assert.equal(second.recorded, false)
    assert.equal(second.duplicateOf, 1)
  })
})
