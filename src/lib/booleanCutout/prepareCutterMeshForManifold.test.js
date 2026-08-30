import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import {
  CutterPreparationErrorCode,
  UNSAFE_OPEN_BOUNDARIES_MESSAGE,
} from './cutterPreparationErrors.js'
import {
  formatBooleanCutoutFailure,
  BOOLEAN_CUTOUT_UNSAFE_OPEN_GUIDANCE,
  BOOLEAN_CUTOUT_UNSAFE_OPEN_PRIMARY,
} from './formatBooleanCutoutFailure.js'
import { prepareCutterMeshFromGeometry } from './prepareCutterMeshForManifold.js'
import { repairSmallBoundaryLoops } from './repairSmallBoundaryLoops.js'
import { loadStlFromArrayBuffer } from '../loadStlFromArrayBuffer.js'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function openTriangleGeometry() {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0,
        10, 0, 0,
        0, 10, 0,
      ],
      3,
    ),
  )
  geometry.setIndex([0, 1, 2])
  return geometry
}

function positionsToBuffers(geometry) {
  const position = geometry.getAttribute('position')
  const vertProperties = new Float32Array(position.count * 3)
  for (let i = 0; i < position.count; i += 1) {
    vertProperties[i * 3] = position.getX(i)
    vertProperties[i * 3 + 1] = position.getY(i)
    vertProperties[i * 3 + 2] = position.getZ(i)
  }

  const index = geometry.getIndex()
  const triVerts = index
    ? new Uint32Array(index.array)
    : new Uint32Array(position.count)

  if (!index) {
    for (let i = 0; i < position.count; i += 1) {
      triVerts[i] = i
    }
  }

  return { vertProperties, triVerts }
}

describe('formatBooleanCutoutFailure', () => {
  it('maps UNSAFE_OPEN_BOUNDARIES to concise user-facing copy', () => {
    const error = new Error(UNSAFE_OPEN_BOUNDARIES_MESSAGE)
    error.code = CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES
    error.boundaryDiagnostics = {
      boundaryLoopCount: 2,
      repairableLoopCount: 0,
      unsafeLoopCount: 2,
      largestBoundaryLoopEdgeCount: 120,
      largestBoundaryLoopPerimeter: 45.2,
      smallestBoundaryLoopPerimeter: 12.1,
      openEdgeCount: 240,
    }

    const formatted = formatBooleanCutoutFailure(error)
    assert.equal(formatted.primary, BOOLEAN_CUTOUT_UNSAFE_OPEN_PRIMARY)
    assert.equal(formatted.guidance, BOOLEAN_CUTOUT_UNSAFE_OPEN_GUIDANCE)
    assert.match(formatted.technicalDetails, /Boundary loop count: 2/)
    assert.match(formatted.technicalDetails, /Open edge count: 240/)
    assert.equal(formatted.code, CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES)
  })
})

describe('prepareCutterMeshFromGeometry', () => {
  it('prepares a watertight cube for exact boolean cutout', () => {
    const geometry = new THREE.BoxGeometry(20, 20, 20)
    const prepared = prepareCutterMeshFromGeometry(geometry)
    geometry.dispose()

    assert.ok(prepared.triVerts.length >= 12)
    assert.equal(prepared.diagnostics.boundaryEdgeCount, 0)
    assert.equal(prepared.diagnostics.nonManifoldEdgeCount, 0)
  })

  it('prepares the Hammer STL fixture for exact boolean cutout', () => {
    const fileBuffer = readFileSync(join(repoRoot, 'tmp-diagnose/hammer.stl'))
    const arrayBuffer = fileBuffer.buffer.slice(
      fileBuffer.byteOffset,
      fileBuffer.byteOffset + fileBuffer.byteLength,
    )
    const loaded = loadStlFromArrayBuffer(arrayBuffer, 'hammer.stl')
    const prepared = prepareCutterMeshFromGeometry(loaded.geometry)
    loaded.geometry.dispose()

    assert.ok(prepared.triVerts.length > 0)
    assert.equal(prepared.diagnostics.boundaryEdgeCount, 0)
    assert.equal(prepared.diagnostics.nonManifoldEdgeCount, 0)
  })

  it('fails open meshes with structured UNSAFE_OPEN_BOUNDARIES before worker prep', () => {
    const geometry = openTriangleGeometry()
    const { vertProperties, triVerts } = positionsToBuffers(geometry)
    geometry.dispose()

    assert.throws(
      () =>
        repairSmallBoundaryLoops(vertProperties, triVerts, {
          boundingBoxDiagonal: 20,
        }),
      (error) => {
        assert.equal(error.code, CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES)
        assert.equal(error.message, UNSAFE_OPEN_BOUNDARIES_MESSAGE)
        assert.ok(error.boundaryDiagnostics)
        assert.ok(error.boundaryDiagnostics.boundaryLoopCount >= 1)
        assert.ok(error.boundaryDiagnostics.openEdgeCount >= 3)
        assert.equal(typeof error.boundaryDiagnostics.unsafeLoopCount, 'number')
        return true
      },
    )

    assert.throws(
      () => prepareCutterMeshFromGeometry(openTriangleGeometry()),
      (error) => error.code === CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES,
    )
  })
})
