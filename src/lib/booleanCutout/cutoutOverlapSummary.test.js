import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  computeBlankBoundsFromBlock,
  computeCutoutOverlapSummary,
  computeTriangleMeshBounds,
  isCutoutRequiredFromJobInput,
  isCutoutRequiredFromOverlapSummary,
} from './cutoutOverlapSummary.js'

describe('cutoutOverlapSummary', () => {
  it('detects overlap between cutter and blank bounds', () => {
    const jobInput = {
      block: {
        widthMm: 84,
        depthMm: 42,
        baseHeightMm: 5,
        wallHeightMm: 20,
        lipHeightMm: 3,
      },
      cutters: [
        {
          vertProperties: new Float32Array([
            -10, 8, -5,
            10, 18, 5,
          ]),
        },
      ],
    }

    const summary = computeCutoutOverlapSummary(jobInput)
    assert.equal(summary.boundsOverlap, true)
    assert.ok(summary.intersectionVolume > 0)
  })

  it('reports no overlap when the cutter sits above the blank', () => {
    const blankBounds = computeBlankBoundsFromBlock({
      widthMm: 84,
      depthMm: 42,
      baseHeightMm: 5,
      wallHeightMm: 20,
      lipHeightMm: 3,
    })
    const cutterBounds = computeTriangleMeshBounds({
      vertProperties: new Float32Array([
        -5, 40, -5,
        5, 50, 5,
      ]),
    })

    const summary = computeCutoutOverlapSummary({
      block: {
        widthMm: 84,
        depthMm: 42,
        baseHeightMm: 5,
        wallHeightMm: 20,
        lipHeightMm: 3,
      },
      cutters: [{ vertProperties: new Float32Array([-5, 40, -5, 5, 50, 5]) }],
    })

    assert.equal(summary.boundsOverlap, false)
    assert.equal(summary.intersectionVolume, 0)
    assert.deepEqual(summary.blankBounds, blankBounds)
    assert.deepEqual(summary.cutterBounds, cutterBounds)
  })

  it('derives cutoutRequired from overlap summary', () => {
    assert.equal(
      isCutoutRequiredFromOverlapSummary({
        boundsOverlap: true,
        intersectionVolume: 12,
      }),
      true,
    )
    assert.equal(
      isCutoutRequiredFromOverlapSummary({
        boundsOverlap: false,
        intersectionVolume: 0,
      }),
      false,
    )
    assert.equal(
      isCutoutRequiredFromJobInput({
        block: {
          widthMm: 84,
          depthMm: 42,
          baseHeightMm: 5,
          wallHeightMm: 20,
          lipHeightMm: 3,
        },
        cutters: [{ vertProperties: new Float32Array([-5, 40, -5, 5, 50, 5]) }],
      }),
      false,
    )
  })
})
