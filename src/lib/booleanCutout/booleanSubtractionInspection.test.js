import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3,
  mapBooleanSubtractionNoOpReason,
} from './booleanSubtractionInspection.js'
import { resolveSubtractionPhase } from './booleanSubtractionDiagnostics.js'

describe('booleanSubtractionInspection', () => {
  it('classifies no-op removals by overlap and volume', () => {
    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 0,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: false,
      }),
      'cutter-empty',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: false,
      }),
      'no-bounds-overlap',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: true,
      }),
      'zero-intersection',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 50,
        removedVolume: BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3,
        boundsOverlap: true,
      }),
      'zero-removed-volume',
    )

    assert.equal(
      mapBooleanSubtractionNoOpReason({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 50,
        removedVolume: 120,
        boundsOverlap: true,
      }),
      null,
    )
  })
})

describe('booleanSubtractionDiagnostics', () => {
  it('labels upload-init-complete as initial phase', () => {
    assert.equal(resolveSubtractionPhase('upload-init-complete'), 'initial')
    assert.equal(resolveSubtractionPhase('fingerprint-change'), 'after-move')
  })
})
