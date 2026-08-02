import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  clearDisplayCutterGeometryCache,
  getOrCreateClosedDisplayCutoutProxy,
  resetDisplayCutterFallbackLogsForTests,
} from './displayCutterGeometry.js'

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

describe('displayCutterGeometry', () => {
  it('builds a closed display proxy for open meshes without using raw triangles', () => {
    resetDisplayCutterFallbackLogsForTests()
    clearDisplayCutterGeometryCache()
    const geometry = createOpenSheetGeometry()
    const rotation = new THREE.Quaternion()

    const result = getOrCreateClosedDisplayCutoutProxy({
      geometry,
      rotation,
      modelId: 'open-sheet',
      viewRevision: 0,
      clearanceMm: 0,
      assetId: 'asset-open-sheet',
      modelName: 'Open Sheet',
    })

    assert.ok(result)
    assert.ok(result.geometry)
    assert.notEqual(result.source, 'unavailable')
    assert.notEqual(result.displayProxySource, 'unavailable')
    assert.equal(result.displayProxyStatus, 'ready')
    assert.equal(result.exactCutterStatus, 'failed')

    geometry.dispose()
    result.geometry.dispose()
    result.edgesGeometry?.dispose?.()
  })

  it('never throws for empty geometry and marks instant preview unavailable', () => {
    resetDisplayCutterFallbackLogsForTests()
    clearDisplayCutterGeometryCache()
    const geometry = new THREE.BufferGeometry()
    const rotation = new THREE.Quaternion()

    const result = getOrCreateClosedDisplayCutoutProxy({
      geometry,
      rotation,
      modelId: 'empty-sheet',
      viewRevision: 0,
      assetId: 'asset-empty-sheet',
      modelName: 'Empty Sheet',
    })

    assert.ok(result)
    assert.equal(result.unavailable, true)
    assert.equal(result.source, 'unavailable')
    assert.ok(result.warning)
  })
})
