import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { formatExportCutterFailure } from './formatExportCutterFailure.js'
import {
  logMultiExportComplete,
  logMultiExportCutter,
  logMultiExportStart,
  resetMultiObjectExportDiagnosticsForTests,
} from './multiObjectExportDiagnostics.js'

describe('formatExportCutterFailure', () => {
  it('includes object name, stage, and reason', () => {
    const message = formatExportCutterFailure({
      objectName: 'cube.stl',
      stage: 'cutter-preparation',
      message: 'Mesh is not watertight.',
    })

    assert.match(message, /cube\.stl/)
    assert.match(message, /cutter-preparation/)
    assert.match(message, /Mesh is not watertight/)
  })
})

describe('multiObjectExportDiagnostics', () => {
  it('no-ops safely outside dev mode', () => {
    resetMultiObjectExportDiagnosticsForTests()

    logMultiExportStart({
      fingerprint: 'fp-1',
      enabledObjectCount: 2,
      objectIds: ['a', 'b'],
      blankFingerprint: 'blank-1',
    })
    logMultiExportCutter({
      objectId: 'a',
      sourceTriangleCount: 12,
      preparedTriangleCount: 12,
      preparationMs: 1,
      status: 'ok',
    })
    logMultiExportComplete({
      exportKey: 'fp-1',
      cutterCount: 2,
      totalMs: 10,
      outputTriangleCount: 100,
      outputByteLength: 5000,
    })

    assert.ok(true)
  })
})
