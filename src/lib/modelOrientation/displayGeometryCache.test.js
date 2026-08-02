import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  countGeometryTriangles,
  DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD,
  getDisplayGeometry,
} from './displayGeometryCache.js'

describe('displayGeometryCache', () => {
  it('returns source geometry for low triangle counts', () => {
    const geometry = new THREE.BoxGeometry(10, 10, 10)
    const display = getDisplayGeometry('model-a', geometry, 0)
    assert.equal(display, geometry)
    assert.ok(countGeometryTriangles(display) <= DISPLAY_GEOMETRY_FULL_DETAIL_THRESHOLD)
    geometry.dispose()
  })

  it('caches display geometry by model revision', () => {
    const geometry = new THREE.BoxGeometry(12, 8, 6)
    const first = getDisplayGeometry('model-b', geometry, 1)
    const second = getDisplayGeometry('model-b', geometry, 1)
    assert.equal(first, second)
    geometry.dispose()
  })
})
