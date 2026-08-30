import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { CutterPreparationErrorCode } from './cutterPreparationErrors.js'
import {
  OUTER_SHELL_MAX_TRIANGLES,
  assessOuterShellComplexity,
  assertOuterShellComplexityAllowed,
  estimateOuterShellMemoryBudget,
  extractOuterShellComplexityMetrics,
} from './outerShellComplexity.js'
import { formatBooleanCutoutFailure } from './formatBooleanCutoutFailure.js'

function subdividedSphere(targetTriangles) {
  let level = 0
  let geometry = new THREE.IcosahedronGeometry(40, level)
  while (true) {
    const index = geometry.getIndex()
    const triangles = index ? index.count / 3 : geometry.attributes.position.count / 3
    if (triangles >= targetTriangles) {
      return geometry
    }
    geometry.dispose()
    level += 1
    geometry = new THREE.IcosahedronGeometry(40, level)
  }
}

describe('outerShellComplexity safety gate', () => {
  it('allows small synthetic fixtures under triangle limit', () => {
    for (const target of [10_000, 25_000]) {
      const geometry = subdividedSphere(target)
      const metrics = extractOuterShellComplexityMetrics(geometry)
      const assessment = assessOuterShellComplexity(metrics)
      geometry.dispose()
      assert.ok(
        metrics.triangleCount >= target,
        `expected at least ${target} triangles`,
      )
      assert.equal(assessment.allowed, true, `expected ${target} tris to pass`)
    }
  })

  it('blocks synthetic fixtures above triangle limit', () => {
    const geometry = subdividedSphere(OUTER_SHELL_MAX_TRIANGLES + 5_000)
    const metrics = extractOuterShellComplexityMetrics(geometry)
    const assessment = assessOuterShellComplexity(metrics)
    geometry.dispose()

    assert.ok(metrics.triangleCount > OUTER_SHELL_MAX_TRIANGLES)
    assert.equal(assessment.allowed, false)
    assert.ok(assessment.reasons.some((reason) => reason.includes('triangleCount')))
  })

  it('blocks large file sizes before preprocessing starts', () => {
    const geometry = new THREE.BoxGeometry(10, 10, 10)
    assert.throws(
      () =>
        assertOuterShellComplexityAllowed(geometry, {
          fileSizeBytes: 8 * 1024 * 1024,
        }),
      (error) =>
        error.code === CutterPreparationErrorCode.OUTER_SHELL_TOO_COMPLEX,
    )
    geometry.dispose()
  })

  it('formats a user-facing complexity warning', () => {
    const geometry = subdividedSphere(OUTER_SHELL_MAX_TRIANGLES + 1_000)
    let error = null
    try {
      assertOuterShellComplexityAllowed(geometry)
    } catch (caught) {
      error = caught
    } finally {
      geometry.dispose()
    }

    const formatted = formatBooleanCutoutFailure(error)
    assert.match(
      formatted.primary,
      /too complex for Ignore internal cavities/i,
    )
    assert.match(formatted.guidance, /Exact model mode/i)
  })

  it('estimates voxel and rasterization budgets for profiling fixtures', () => {
    const geometry = subdividedSphere(50_000)
    const metrics = extractOuterShellComplexityMetrics(geometry)
    const memory = estimateOuterShellMemoryBudget(metrics)
    geometry.dispose()

    assert.ok(memory.voxelCount > 0)
    assert.ok(memory.estimatedRasterizationOps > metrics.triangleCount)
    assert.ok(memory.peakApproximateBytes > memory.gridBytes)
    assert.ok(memory.largestArrays.length > 0)
  })
})
