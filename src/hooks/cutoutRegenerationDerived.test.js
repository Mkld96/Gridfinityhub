import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  computeCutoutNeedsUpdate,
  computeIsCutoutStale,
} from './cutoutRegenerationDerived.js'

describe('cutoutRegenerationDerived no-overlap', () => {
  it('treats cutout as current when no subtraction is required', () => {
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: [{ id: 'a' }],
        generationFingerprint: 'fp-new',
        storedFingerprint: 'fp-old',
        hasAuthoritativeGeometry: true,
        cutoutRequired: false,
      }),
      false,
    )
    assert.equal(
      computeCutoutNeedsUpdate({
        isCutoutStale: true,
        cutoutRequired: false,
      }),
      false,
    )
  })

  it('still marks stale cutouts when overlap exists', () => {
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: [{ id: 'a' }],
        generationFingerprint: 'fp-new',
        storedFingerprint: 'fp-old',
        hasAuthoritativeGeometry: true,
        cutoutRequired: true,
      }),
      true,
    )
    assert.equal(
      computeCutoutNeedsUpdate({
        isCutoutStale: true,
        cutoutRequired: true,
      }),
      true,
    )
  })
})
