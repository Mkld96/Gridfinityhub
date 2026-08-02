import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { buildGridfinityBlankJobInput } from './buildGridfinityBlankJobInput.js'

describe('buildGridfinityBlankJobInput', () => {
  it('builds a cache key from blank settings only', () => {
    const first = buildGridfinityBlankJobInput({
      gridfinitySettings: {
        gridX: 2,
        gridY: 1,
        previewWallHeightMm: 20,
        previewClearanceMm: 1.5,
      },
    })

    assert.match(first.cacheKey, /"gridX":2/)
    assert.match(first.cacheKey, /"gridY":1/)
    assert.equal(first.block.type, 'gridfinity')
    assert.equal(first.block.blankGenerator, 'gridfinity-v2')
  })

  it('changes cache key when grid dimensions change', () => {
    const twoByOne = buildGridfinityBlankJobInput({
      gridfinitySettings: {
        gridX: 2,
        gridY: 1,
        previewWallHeightMm: 20,
        previewClearanceMm: 1.5,
      },
    })
    const threeByOne = buildGridfinityBlankJobInput({
      gridfinitySettings: {
        gridX: 3,
        gridY: 1,
        previewWallHeightMm: 20,
        previewClearanceMm: 1.5,
      },
    })

    assert.notEqual(twoByOne.cacheKey, threeByOne.cacheKey)
  })

  it('does not include object placement in block params', () => {
    const input = buildGridfinityBlankJobInput({
      gridfinitySettings: {
        gridX: 1,
        gridY: 1,
        previewWallHeightMm: 12,
        previewClearanceMm: 1,
      },
    })

    const serialized = JSON.stringify(input.block)
    assert.doesNotMatch(serialized, /positionOffset/)
    assert.doesNotMatch(serialized, /selectedObjectId/)
    assert.doesNotMatch(serialized, /cutter/)
  })
})
