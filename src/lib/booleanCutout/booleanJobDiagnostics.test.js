import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  extractStackTop,
  logBooleanJobFailed,
  logBooleanWorkerStage,
} from './booleanJobDiagnostics.js'

describe('booleanJobDiagnostics', () => {
  it('extractStackTop returns first stack frame', () => {
    const error = new Error('boom')
    error.stack = 'Error: boom\n    at foo (bar.js:1:1)\n    at baz (bar.js:2:2)'
    assert.equal(extractStackTop(error), 'at foo (bar.js:1:1)')
  })

  it('log helpers emit structured console events', () => {
    const infos = []
    const errors = []
    const originalInfo = console.info
    const originalError = console.error
    console.info = (...args) => infos.push(args)
    console.error = (...args) => errors.push(args)

    try {
      logBooleanWorkerStage({
        requestId: 3,
        stage: 'blank-build-start',
        success: true,
      })
      logBooleanJobFailed({
        requestId: 3,
        trigger: 'upload-init-complete',
        stage: 'cutter-build-complete',
        error: new Error('Manifold cutter import failed'),
        blankCacheKey: 'blank-key',
        objectId: 'obj-1',
      })

      assert.equal(infos.length, 1)
      assert.equal(infos[0][0], '[boolean-worker-stage]')
      assert.equal(infos[0][1].requestId, 3)
      assert.equal(infos[0][1].stage, 'blank-build-start')

      assert.equal(errors.length, 1)
      assert.equal(errors[0][0], '[boolean-job-failed]')
      assert.equal(errors[0][1].requestId, 3)
      assert.equal(errors[0][1].stage, 'cutter-build-complete')
      assert.match(errors[0][1].errorMessage, /Manifold cutter import failed/)
    } finally {
      console.info = originalInfo
      console.error = originalError
    }
  })
})
