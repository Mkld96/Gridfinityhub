import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3,
  classifyBooleanSubtractionNoOp,
} from './booleanSubtractionInspection.js'

describe('booleanSubtractionInspection', () => {
  it('classifies no-op removals by overlap and volume', () => {
    assert.equal(
      classifyBooleanSubtractionNoOp({
        blankVolume: 1000,
        cutterVolume: 0,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: false,
      }),
      'empty-cutter',
    )

    assert.equal(
      classifyBooleanSubtractionNoOp({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 0,
        removedVolume: 0,
        boundsOverlap: false,
      }),
      'cutter-does-not-overlap',
    )

    assert.equal(
      classifyBooleanSubtractionNoOp({
        blankVolume: 1000,
        cutterVolume: 200,
        intersectionVolume: 50,
        removedVolume: BOOLEAN_SUBTRACTION_VOLUME_EPSILON_MM3,
        boundsOverlap: true,
      }),
      'cutter-contained-without-opening',
    )

    assert.equal(
      classifyBooleanSubtractionNoOp({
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
