import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { buildBooleanCutoutStlArrayBuffer } from './exportBooleanCutoutStl.js'
import { loadStlFromArrayBuffer } from '../loadStlFromArrayBuffer.js'
import { inspectExportMeshGeometry } from './exportGeometryInspection.js'
import { validateBooleanCutoutForExport } from './validateBooleanCutoutExport.js'

function makeWatertightTetrahedronGeometry() {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array([
    0, 0, 0,
    20, 0, 0,
    0, 20, 0,
    0, 0, 20,
  ])
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(
    new THREE.BufferAttribute(
      new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]),
      1,
    ),
  )
  return geometry
}

describe('validateBooleanCutoutForExport', () => {
  it('validates a watertight indexed solid', () => {
    const geometry = makeWatertightTetrahedronGeometry()
    const validation = validateBooleanCutoutForExport(geometry)
    assert.equal(validation.ok, true)
    assert.ok(validation.triangleCount > 0)
    validation.exportGeometry?.dispose?.()
    geometry.dispose()
  })
})

describe('export STL round-trip', () => {
  it('exports and reimports through the project STL loader', () => {
    const geometry = makeWatertightTetrahedronGeometry()
    const { buffer, triangleCount } = buildBooleanCutoutStlArrayBuffer({
      authoritativeGeometry: geometry,
      sourceFileName: 'test-cube.stl',
      gridX: 2,
      gridY: 2,
    })

    assert.ok(buffer.byteLength > 0)
    assert.ok(triangleCount > 0)

    const loaded = loadStlFromArrayBuffer(buffer, 'test-cube.stl')
    const inspection = inspectExportMeshGeometry(loaded.geometry)

    assert.ok(loaded.geometry.attributes.position.count > 0)
    assert.equal(inspection.nonFiniteVertexCount, 0)
    assert.equal(inspection.invalidIndexCount, 0)
    assert.equal(inspection.degenerateTriangleCount, 0)
    assert.ok(inspection.triangleCount > 0)

    loaded.geometry.dispose()
    geometry.dispose()
    URL.revokeObjectURL(loaded.objectUrl)
  })

  it('loses indexed topology through STL serialization', () => {
    const geometry = makeWatertightTetrahedronGeometry()
    assert.ok(geometry.getIndex())

    const { buffer } = buildBooleanCutoutStlArrayBuffer({
      authoritativeGeometry: geometry,
    })
    const loaded = loadStlFromArrayBuffer(buffer, 'test-cube.stl')

    assert.equal(loaded.geometry.getIndex(), null)
    assert.ok(loaded.geometry.attributes.position.count > 0)

    loaded.geometry.dispose()
    geometry.dispose()
    URL.revokeObjectURL(loaded.objectUrl)
  })
})
