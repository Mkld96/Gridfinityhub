import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CutoutResultCache } from './cutoutResultCache.js'

function makeCloneableGeometry(label) {
  return {
    uuid: label,
    clone() {
      return makeCloneableGeometry(`${label}-clone`)
    },
  }
}

describe('center model cache reuse', () => {
  it('must apply cached geometry instead of skipping schedule only', () => {
    const cache = new CutoutResultCache()
    const fingerprint = 'centered-fingerprint'
    assert.equal(cache.peek(fingerprint), null)

    cache.set(fingerprint, {
      authoritativeGeometry: makeCloneableGeometry('auth'),
      renderGeometry: makeCloneableGeometry('render'),
    })

    assert.ok(cache.peek(fingerprint))
    const cloned = cache.clone(fingerprint)
    assert.ok(cloned?.authoritativeGeometry?.clone)
    assert.ok(cloned?.renderGeometry?.clone)
  })
})
