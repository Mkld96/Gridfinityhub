import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import { buildBooleanCutoutStlArrayBuffer } from './exportBooleanCutoutStl.js'
import {
  formatExportValidationDiagnostics,
  inspectExportMeshGeometry,
} from './exportGeometryInspection.js'
import { formatExportValidationUserMessage } from './formatExportValidationUserMessage.js'
import { loadStlFromArrayBuffer } from '../loadStlFromArrayBuffer.js'
import {
  inspectWeldedExportTopology,
  validateBooleanCutoutForExport,
} from './validateBooleanCutoutExport.js'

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

function makeNonIndexedTriangleSoup() {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array([
    0, 0, 0, 20, 0, 0, 0, 20, 0,
    0, 0, 0, 0, 20, 0, 0, 0, 20,
    0, 0, 0, 0, 0, 20, 20, 0, 0,
    20, 0, 0, 0, 0, 20, 0, 20, 0,
  ])
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  return geometry
}

function makeOpenBoxGeometry() {
  return new THREE.BoxGeometry(10, 10, 10)
}

function reportCase(name, result) {
  return {
    case: name,
    preExportOk: result.preExport?.ok ?? null,
    serializedBytes: result.serializedBytes ?? null,
    reimportTriangleCount: result.reimport?.triangleCount ?? null,
    weldedBoundaryEdges: result.welded?.boundaryEdgeCount ?? null,
    weldedNonManifoldEdges: result.welded?.nonManifoldEdgeCount ?? null,
    exportAllowed: result.exportAllowed,
  }
}

async function runExportCase(name, geometry, { expectExportAllowed = true } = {}) {
  const preExport = validateBooleanCutoutForExport(geometry)
  let serializedBytes = null
  let reimport = null
  let welded = null
  let exportAllowed = false

  if (preExport.ok) {
    try {
      const built = buildBooleanCutoutStlArrayBuffer({
        authoritativeGeometry: geometry,
      })
      serializedBytes = built.buffer.byteLength
      exportAllowed = true
      const loaded = loadStlFromArrayBuffer(built.buffer, `${name}.stl`)
      reimport = inspectExportMeshGeometry(loaded.geometry)
      welded = inspectWeldedExportTopology(loaded.geometry)
      loaded.geometry.dispose()
      URL.revokeObjectURL(loaded.objectUrl)
    } catch (error) {
      exportAllowed = false
    }
  }

  preExport.exportGeometry?.dispose?.()
  if (preExport.exportGeometry !== geometry) {
    geometry.dispose?.()
  }

  if (expectExportAllowed) {
    assert.equal(exportAllowed, true, `${name} should export`)
  }

  return reportCase(name, {
    preExport,
    serializedBytes,
    reimport,
    welded,
    exportAllowed,
  })
}

describe('export validation matrix', () => {
  it('formats failed validation diagnostics with expanded scalar fields', () => {
    const payload = formatExportValidationDiagnostics({
      stage: 'topology',
      reasons: ['boundary-edges'],
      inspection: inspectExportMeshGeometry(makeWatertightTetrahedronGeometry()),
      boundaryEdgeCount: 12,
      nonManifoldEdgeCount: 0,
    })

    assert.equal(payload.stage, 'topology')
    assert.deepEqual(payload.reasons, ['boundary-edges'])
    assert.equal(payload.boundaryEdgeCount, 12)
    assert.equal(payload.indexed, true)
    assert.ok(payload.indexCount > 0)
  })

  it('A: validates indexed watertight solid (cube substitute)', async () => {
    const geometry = makeWatertightTetrahedronGeometry()
    const summary = await runExportCase('indexed-tetrahedron', geometry)
    assert.equal(summary.preExportOk, true)
    assert.ok(summary.serializedBytes > 0)
    assert.equal(summary.weldedBoundaryEdges, 0)
    assert.equal(summary.weldedNonManifoldEdges, 0)
  })

  it('B: validates non-indexed triangle soup after welding', async () => {
    const geometry = makeNonIndexedTriangleSoup()
    const validation = validateBooleanCutoutForExport(geometry)
    assert.equal(validation.ok, true)
    const welded = inspectWeldedExportTopology(geometry)
    assert.equal(welded.boundaryEdgeCount, 0)
    assert.equal(welded.weldedForValidation, true)
    validation.exportGeometry?.dispose?.()
    geometry.dispose()
  })

  it('C: rejects open box topology before export', async () => {
    const geometry = makeOpenBoxGeometry()
    const validation = validateBooleanCutoutForExport(geometry)
    assert.equal(validation.ok, false)
    assert.match(
      formatExportValidationUserMessage(validation),
      /split into separate pieces|not watertight|boundary|Export failed/i,
    )
    geometry.dispose()
  })

  it('J: round-trips STL and reports welded topology after reimport', async () => {
    const geometry = makeWatertightTetrahedronGeometry()
    const summary = await runExportCase('stl-round-trip', geometry)
    assert.equal(summary.reimportTriangleCount > 0, true)
    assert.equal(summary.weldedBoundaryEdges, 0)
    assert.equal(summary.weldedNonManifoldEdges, 0)
  })
})
