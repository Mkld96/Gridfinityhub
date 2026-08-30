import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  countGeometryTriangles,
  DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD,
  DISPLAY_GEOMETRY_SKIP_EDGES_THRESHOLD,
  getDisplayGeometry,
  resolveDisplayGeometry,
} from './displayGeometryCache.js'

function subdividedSphere(targetTriangles) {
  let level = 0
  let geometry = new THREE.IcosahedronGeometry(40, level)
  while (true) {
    const triangles = countGeometryTriangles(geometry)
    if (triangles >= targetTriangles) {
      return geometry
    }
    geometry.dispose()
    level += 1
    geometry = new THREE.IcosahedronGeometry(40, level)
  }
}

describe('displayGeometryCache', () => {
  it('returns source geometry for low triangle counts', () => {
    const geometry = new THREE.BoxGeometry(10, 10, 10)
    const display = getDisplayGeometry('model-a', geometry, 0)
    assert.equal(display, geometry)
    assert.ok(countGeometryTriangles(display) <= DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD)
    geometry.dispose()
  })

  it('caches display geometry by asset revision', () => {
    const geometry = new THREE.BoxGeometry(12, 8, 6)
    const first = resolveDisplayGeometry('model-b', geometry, 1, 'asset-b')
    const second = resolveDisplayGeometry('model-b', geometry, 1, 'asset-b')
    assert.equal(first.geometry, second.geometry)
    assert.equal(second.fromCache, true)
    geometry.dispose()
  })

  it('uses direct-high-poly fallback above full-detail threshold without CPU simplify', () => {
    const geometry = subdividedSphere(DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD + 5_000)
    const result = resolveDisplayGeometry('large', geometry, 0, 'asset-large')

    assert.equal(result.strategy, 'direct-high-poly')
    assert.equal(result.geometry, geometry)
    assert.equal(result.displayTriangleCount, result.sourceTriangleCount)
    assert.ok(result.timings.simplifyDurationMs === 0)
    assert.ok(result.timings.totalDisplayPrepDurationMs < 50)
    geometry.dispose()
  })

  it('skips guide edges for high-poly direct fallback', () => {
    const geometry = subdividedSphere(DISPLAY_GEOMETRY_SKIP_EDGES_THRESHOLD + 1_000)
    const result = resolveDisplayGeometry('edges', geometry, 0, 'asset-edges')
    assert.equal(result.skipGuideEdges, true)
    geometry.dispose()
  })

  it('keeps guide edges for medium models below skip threshold', () => {
    const geometry = subdividedSphere(DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD + 2_000)
    const result = resolveDisplayGeometry('medium', geometry, 0, 'asset-medium')
    assert.equal(result.strategy, 'direct-high-poly')
    assert.equal(result.skipGuideEdges, false)
    assert.ok(result.timings.totalDisplayPrepDurationMs < 50)
    geometry.dispose()
  })
})
