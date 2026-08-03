import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import Module from 'manifold-3d'
import * as THREE from 'three'
import { buildGridfinityBlankBodyWithDiagnostics } from '../gridfinity/blankBody/buildGridfinityBlankBodyManifold.js'
import { GRIDFINITY_UNIT_MM } from '../gridfinity/recommendGridSize.js'
import {
  PREVIEW_BASE_HEIGHT_MM,
  PREVIEW_LIP_HEIGHT_MM,
} from '../gridfinity/previewBinLayout.js'
import { DEFAULT_EXTERIOR_FOOTPRINT_PROFILE } from '../gridfinity/blankBody/binExteriorFootprint.js'
import { summarizeManifoldMesh } from '../gridfinity/blankBody/meshMeshSummary.js'
import { analyzeTriangleMeshEdges } from './cutterMeshDiagnostics.js'
import {
  authoritativeGeometryFromManifoldMesh,
  createBooleanCutoutGeometryFromManifold,
} from './manifoldToThreeGeometry.js'
import {
  cleanExportMeshTriangles,
  inspectExportMeshGeometry,
  prepareAuthoritativeGeometryForExport,
} from './exportGeometryInspection.js'
import { inspectExportTopologyAtStages } from './exportTopologyDiagnostics.js'
import { buildBooleanCutoutStlArrayBuffer } from './exportBooleanCutoutStl.js'
import { loadStlFromArrayBuffer } from '../loadStlFromArrayBuffer.js'
import {
  inspectWeldedExportTopology,
  validateBooleanCutoutForExport,
} from './validateBooleanCutoutExport.js'

let wasmPromise = null

async function getWasm() {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const wasm = await Module()
      wasm.setup()
      return wasm
    })()
  }
  return wasmPromise
}

function copyMesh(mesh) {
  return {
    numProp: mesh.numProp,
    vertProperties: new Float32Array(mesh.vertProperties),
    triVerts: new Uint32Array(mesh.triVerts),
  }
}

function defaultBlankParams({ gridX = 2, gridY = 2 } = {}) {
  const wallHeightMm = 20
  return {
    gridX,
    gridY,
    widthMm: gridX * GRIDFINITY_UNIT_MM,
    depthMm: gridY * GRIDFINITY_UNIT_MM,
    baseHeightMm: PREVIEW_BASE_HEIGHT_MM,
    wallHeightMm,
    lipHeightMm: PREVIEW_LIP_HEIGHT_MM,
    heightMm: PREVIEW_BASE_HEIGHT_MM + wallHeightMm + PREVIEW_LIP_HEIGHT_MM,
    undersideStyle: 'detailed',
    exteriorFootprintProfile: DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  }
}

function topologyFromGeometry(geometry) {
  const index = geometry.getIndex()
  return analyzeTriangleMeshEdges(index ? index.array : null)
}

async function buildBlankAuthoritativeGeometry(params = defaultBlankParams()) {
  const wasm = await getWasm()
  const build = buildGridfinityBlankBodyWithDiagnostics(wasm, params)
  const rawMesh = copyMesh(build.manifold.getMesh())
  build.manifold.delete?.()
  return createBooleanCutoutGeometryFromManifold(rawMesh).authoritativeGeometry
}

describe('export topology pipeline (manifold)', () => {
  it('blank-only: preserves Manifold sliver facets through export validation', async () => {
    const authoritativeGeometry = await buildBlankAuthoritativeGeometry()
    const initial = inspectExportMeshGeometry(authoritativeGeometry)
    assert.equal(initial.ok, true, 'sliver facets must not fail inspection')
    assert.equal(initial.degenerateTriangleCount, 0)

    const prepared = prepareAuthoritativeGeometryForExport(authoritativeGeometry)
    assert.equal(prepared.repaired, false)
    assert.equal(topologyFromGeometry(prepared.geometry).boundaryEdgeCount, 0)

    const validation = validateBooleanCutoutForExport(authoritativeGeometry)
    assert.equal(validation.ok, true, validation.message ?? 'export validation failed')

    validation.exportGeometry?.dispose?.()
    authoritativeGeometry.dispose()
  })

  it('reports zero boundary edges at each pre-export pipeline stage', async () => {
    const wasm = await getWasm()
    const build = buildGridfinityBlankBodyWithDiagnostics(wasm, defaultBlankParams({ gridX: 1, gridY: 1 }))
    const rawMesh = copyMesh(build.manifold.getMesh())
    const { stages, disposables } = inspectExportTopologyAtStages(rawMesh)

    assert.equal(stages.rawManifold.boundaryEdgeCount, 0)
    assert.equal(stages.convertedIndexed.boundaryEdgeCount, 0)
    assert.equal(stages.afterCleanup.boundaryEdgeCount, 0)
    assert.equal(stages.afterPrepare.boundaryEdgeCount, 0)
    assert.equal(stages.beforeStlExport.boundaryEdgeCount, 0)

    disposables.forEach((geometry) => geometry.dispose?.())
    build.manifold.delete?.()
  })

  it('boolean subtract cutter keeps manifold mesh watertight after conversion', async () => {
    const wasm = await getWasm()
    const build = buildGridfinityBlankBodyWithDiagnostics(wasm, defaultBlankParams())
    const blank = build.manifold
    const cutter = wasm.Manifold.cube([8, 6, 8], true).translate(0, 18, 0)
    const result = blank.subtract(cutter)
    assert.equal(result.status?.() ?? 'NoError', 'NoError')

    const resultMesh = copyMesh(result.getMesh())
    const converted = authoritativeGeometryFromManifoldMesh(resultMesh)
    assert.equal(summarizeManifoldMesh(resultMesh).boundaryEdgeCount, 0)
    assert.equal(topologyFromGeometry(converted).boundaryEdgeCount, 0)

    converted.dispose()
    result.delete?.()
    cutter.delete?.()
    blank.delete?.()
  })

  it('round-trips blank STL with welded topology at zero boundary edges', async () => {
    const authoritativeGeometry = await buildBlankAuthoritativeGeometry(defaultBlankParams({ gridX: 1, gridY: 1 }))
    const { buffer } = buildBooleanCutoutStlArrayBuffer({ authoritativeGeometry })
    const loaded = loadStlFromArrayBuffer(buffer, 'blank-round-trip.stl')
    const welded = inspectWeldedExportTopology(loaded.geometry)

    assert.equal(welded.boundaryEdgeCount, 0)
    assert.equal(welded.nonManifoldEdgeCount, 0)

    loaded.geometry.dispose()
    authoritativeGeometry.dispose()
    URL.revokeObjectURL(loaded.objectUrl)
  })

  it('cleanup never removes watertight Manifold triangles', async () => {
    const authoritativeGeometry = await buildBlankAuthoritativeGeometry()
    const cleanup = cleanExportMeshTriangles(authoritativeGeometry)
    assert.equal(cleanup.removedDegenerate, 0)
    assert.equal(cleanup.inputTriangles, cleanup.outputTriangles)
    assert.equal(topologyFromGeometry(cleanup.geometry).boundaryEdgeCount, 0)
    if (cleanup.geometry !== authoritativeGeometry) {
      cleanup.geometry.dispose()
    }
    authoritativeGeometry.dispose()
  })
})
