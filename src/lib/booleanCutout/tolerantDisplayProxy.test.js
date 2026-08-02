import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { buildTolerantDisplayProxyGeometry } from './tolerantDisplayProxy.js'

function createOpenSheetGeometry() {
  const geometry = new THREE.BufferGeometry()
  const vertices = new Float32Array([
    0, 0, 0,
    10, 0, 0,
    10, 0, 10,
    0, 0, 10,
  ])
  geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.computeVertexNormals()
  return geometry
}

describe('tolerantDisplayProxy', () => {
  it('does not throw for open source geometry', () => {
    const baked = createOpenSheetGeometry()
    const result = buildTolerantDisplayProxyGeometry(baked)
    baked.dispose()
    result.geometry?.dispose?.()

    assert.ok(result)
    assert.equal(typeof result.status, 'string')
  })

  it('builds a closed proxy for a simple watertight box', () => {
    const baked = new THREE.BoxGeometry(10, 10, 10)
    const result = buildTolerantDisplayProxyGeometry(baked)
    baked.dispose()

    assert.equal(result.status, 'ready')
    assert.ok(result.geometry)
    assert.ok(result.proxyTriangleCount > 0)
    result.geometry.dispose()
  })
})
