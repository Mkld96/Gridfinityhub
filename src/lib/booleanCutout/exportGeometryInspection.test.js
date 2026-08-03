import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  cleanExportMeshTriangles,
  inspectExportMeshGeometry,
} from './exportGeometryInspection.js'
import { buildBooleanCutoutGenerationFingerprint } from './booleanCutoutGenerationFingerprint.js'
import { DEFAULT_GRIDFINITY_SETTINGS } from '../gridfinity/gridfinitySettingsState.js'
import { computeIsCutoutStale } from '../../hooks/cutoutRegenerationDerived.js'
import { computeExactResultIsCurrent } from './editorBinRenderPolicy.js'

function makeWatertightTetrahedronGeometry() {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array([
    0, 0, 0,
    10, 0, 0,
    0, 10, 0,
    0, 0, 10,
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

function makeIndexedBoxGeometry() {
  return makeWatertightTetrahedronGeometry()
}

function makeGeometryWithDegenerateTriangle() {
  const geometry = new THREE.BufferGeometry()
  const positions = new Float32Array([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
  ])
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2, 0, 0, 1]), 1))
  return geometry
}

const sampleObject = {
  id: 'obj-a',
  enabled: true,
  position: { x: 12, y: 0, z: -8 },
  scale: { x: 1, y: 1, z: 1 },
  recessMm: 0,
  clearanceMm: 1.5,
  viewRevision: 0,
  meshRevision: 0,
  autoOrientation: { x: 0, y: 0, z: 0, w: 1 },
  userRotation: { x: 0, y: 0, z: 0, w: 1 },
}

describe('exportGeometryInspection', () => {
  it('accepts a simple indexed watertight box', () => {
    const geometry = makeIndexedBoxGeometry()
    const inspection = inspectExportMeshGeometry(geometry)
    assert.equal(inspection.ok, true)
    assert.ok(inspection.triangleCount > 0)
    assert.equal(inspection.degenerateTriangleCount, 0)
    assert.equal(inspection.invalidIndexCount, 0)
    geometry.dispose()
  })

  it('detects repeated-index triangles', () => {
    const geometry = makeGeometryWithDegenerateTriangle()
    const inspection = inspectExportMeshGeometry(geometry)
    assert.equal(inspection.ok, false)
    assert.ok(inspection.repeatedIndexTriangleCount > 0)
    assert.ok(inspection.degenerateTriangleCount > 0)
    geometry.dispose()
  })

  it('repairs repeated-index triangles and passes re-inspection', () => {
    const geometry = makeGeometryWithDegenerateTriangle()
    const cleaned = cleanExportMeshTriangles(geometry)
    const inspection = inspectExportMeshGeometry(cleaned.geometry)
    assert.equal(inspection.degenerateTriangleCount, 0)
    assert.equal(inspection.repeatedIndexTriangleCount, 0)
    assert.equal(inspection.ok, true)
    geometry.dispose()
    if (cleaned.geometry !== geometry) {
      cleaned.geometry.dispose()
    }
  })
})

describe('center model stale exact display', () => {
  it('marks cutout stale when centered transform changes fingerprint', () => {
    const storedFingerprint = buildBooleanCutoutGenerationFingerprint({
      cutoutObjects: [sampleObject],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    })
    const centeredObject = {
      ...sampleObject,
      position: { x: 0, y: 0, z: 0 },
    }
    const currentFingerprint = buildBooleanCutoutGenerationFingerprint({
      cutoutObjects: [centeredObject],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    })

    assert.notEqual(storedFingerprint, currentFingerprint)
    assert.equal(
      computeIsCutoutStale({
        cutoutObjects: [centeredObject],
        generationFingerprint: currentFingerprint,
        storedFingerprint,
        hasAuthoritativeGeometry: true,
      }),
      true,
    )
  })

  it('hides exact editor display when fingerprint no longer matches', () => {
    const geometry = makeIndexedBoxGeometry()
    const storedFingerprint = buildBooleanCutoutGenerationFingerprint({
      cutoutObjects: [sampleObject],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    })
    const centeredFingerprint = buildBooleanCutoutGenerationFingerprint({
      cutoutObjects: [{ ...sampleObject, position: { x: 0, y: 0, z: 0 } }],
      gridfinitySettings: DEFAULT_GRIDFINITY_SETTINGS,
    })

    const isCurrent = computeExactResultIsCurrent({
      exactResultGeometry: geometry,
      exactResultFingerprint: storedFingerprint,
      currentCutoutFingerprint: centeredFingerprint,
      exactResultStale: true,
    })

    assert.equal(isCurrent, false)
    geometry.dispose()
  })
})
