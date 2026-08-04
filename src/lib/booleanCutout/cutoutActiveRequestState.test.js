import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import {
  hasCompletedCutoutForFingerprint,
  isLiveActiveRequest,
  shouldRecoverStaleActiveFingerprint,
} from './cutoutActiveRequestState.js'

describe('cutoutActiveRequestState', () => {
  it('treats only paired fingerprint and request id as live', () => {
    assert.equal(
      isLiveActiveRequest('fp-a', {
        activeFingerprint: 'fp-a',
        activeRequestId: 3,
      }),
      true,
    )
    assert.equal(
      isLiveActiveRequest('fp-a', {
        activeFingerprint: 'fp-a',
        activeRequestId: null,
      }),
      false,
    )
  })

  it('recovers stale active fingerprint without a live request or completed cutout', () => {
    assert.equal(
      shouldRecoverStaleActiveFingerprint({
        activeFingerprint: 'fp-a',
        activeRequestId: null,
        storedFingerprint: null,
        authoritativeGeometry: null,
      }),
      true,
    )
    assert.equal(
      shouldRecoverStaleActiveFingerprint({
        activeFingerprint: 'fp-a',
        activeRequestId: 2,
        storedFingerprint: null,
        authoritativeGeometry: null,
      }),
      false,
    )
    assert.equal(
      shouldRecoverStaleActiveFingerprint({
        activeFingerprint: 'fp-a',
        activeRequestId: null,
        storedFingerprint: 'fp-a',
        authoritativeGeometry: {},
      }),
      false,
    )
  })

  it('detects completed cutout fingerprints', () => {
    assert.equal(
      hasCompletedCutoutForFingerprint('fp-a', {
        storedFingerprint: 'fp-a',
        authoritativeGeometry: {},
      }),
      true,
    )
    assert.equal(
      hasCompletedCutoutForFingerprint('fp-a', {
        storedFingerprint: 'fp-b',
        authoritativeGeometry: {},
      }),
      false,
    )
  })
})
