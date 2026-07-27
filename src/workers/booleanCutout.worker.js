import Module from 'manifold-3d'
import { buildGridfinityBlankBodyWithDiagnostics } from '../lib/gridfinity/blankBody/buildGridfinityBlankBodyManifold.js'
import { buildSimpleRectangularBlankManifold } from '../lib/gridfinity/blankBody/buildSimpleRectangularBlankManifold.js'
import {
  assertClosedMeshSummary,
  summarizeManifoldMesh,
} from '../lib/gridfinity/blankBody/meshMeshSummary.js'
import { assertManifoldValid } from '../lib/gridfinity/blankBody/manifoldBox.js'

let wasmPromise = null

async function getManifoldWasm() {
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

function createCutterManifold(wasm, cutter) {
  const { Manifold, Mesh } = wasm

  const cutterMesh = new Mesh({
    numProp: cutter.numProp ?? 3,
    triVerts: cutter.triVerts,
    vertProperties: cutter.vertProperties,
  })

  if (typeof cutterMesh.merge === 'function') {
    cutterMesh.merge()
  }

  let status = 'NoError'
  try {
    const cutterManifold = new Manifold(cutterMesh)
    status = cutterManifold.status?.() ?? 'NoError'
    if (status !== 'NoError') {
      cutterManifold.delete?.()
      const error = new wasm.ManifoldError(status)
      error.diagnostics = {
        ...cutter.diagnostics,
        manifoldStatus: status,
        manifoldErrorCode: status,
      }
      throw error
    }
    return cutterManifold
  } catch (error) {
    if (!error.diagnostics) {
      error.diagnostics = {
        ...cutter.diagnostics,
        manifoldStatus: status,
        manifoldErrorCode: error.code ?? error.name ?? status,
      }
    }
    throw error
  }
}

function createBlockManifold(wasm, block) {
  if (block?.type !== 'gridfinity') {
    throw new Error('Boolean cutout requires a Gridfinity blank body definition.')
  }

  if (block.blankGenerator === 'simple') {
    const manifold = buildSimpleRectangularBlankManifold(wasm, block)
    assertManifoldValid(wasm, manifold, 'Simple rectangular blank')
    const summary = summarizeManifoldMesh(manifold.getMesh())
    assertClosedMeshSummary(summary, 'Simple rectangular blank')
    return {
      manifold,
      diagnostics: {
        blankGenerator: 'simple',
        baseCellCount: 0,
        manifoldSolidsBeforeBaseUnion: 1,
        manifoldSolidsBeforeFinalUnion: 1,
        trianglesAfterFinalUnion: summary.triangleCount,
        finalBoundaryEdges: summary.boundaryEdgeCount,
        finalNonManifoldEdges: summary.nonManifoldEdgeCount,
        finalDuplicateTriangles: summary.duplicateTriangleCount,
        renderedResultMeshes: 1,
      },
    }
  }

  return buildGridfinityBlankBodyWithDiagnostics(wasm, block)
}

function runBooleanCutout(wasm, { block, cutter }) {
  let blockManifold = null
  let cutterManifold = null
  let resultManifold = null
  let blankDiagnostics = null

  try {
    const blankBuild = createBlockManifold(wasm, block)
    blockManifold = blankBuild.manifold
    blankDiagnostics = blankBuild.diagnostics

    console.info('[boolean blank]', blankDiagnostics)

    cutterManifold = createCutterManifold(wasm, cutter)

    if (cutterManifold.isEmpty()) {
      throw new Error('Cutter mesh is empty after Manifold import.')
    }

    resultManifold = blockManifold.subtract(cutterManifold)

    if (resultManifold.isEmpty()) {
      throw new Error(
        'Boolean result is empty — the cutter may lie entirely outside the block.',
      )
    }

    assertManifoldValid(wasm, resultManifold, 'Boolean cutout result')

    const resultSummary = summarizeManifoldMesh(resultManifold.getMesh())
    const outMesh = resultManifold.getMesh()

    return {
      mesh: copyMesh(outMesh),
      blankDiagnostics: {
        ...blankDiagnostics,
        resultTriangleCount: resultSummary.triangleCount,
        resultBoundaryEdges: resultSummary.boundaryEdgeCount,
        resultNonManifoldEdges: resultSummary.nonManifoldEdgeCount,
        resultDuplicateTriangles: resultSummary.duplicateTriangleCount,
        renderedResultMeshes: 1,
      },
    }
  } finally {
    blockManifold?.delete?.()
    cutterManifold?.delete?.()
    resultManifold?.delete?.()
  }
}

self.onmessage = async (event) => {
  const { id, block, cutter } = event.data ?? {}

  try {
    const wasm = await getManifoldWasm()
    const { mesh, blankDiagnostics } = runBooleanCutout(wasm, { block, cutter })

    console.info('[boolean result]', blankDiagnostics)

    self.postMessage(
      {
        id,
        ok: true,
        mesh,
        blankDiagnostics,
      },
      [mesh.vertProperties.buffer, mesh.triVerts.buffer],
    )
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      failure: {
        message: error.message,
        code: error.code ?? error.name,
        diagnostics: error.diagnostics ?? cutter?.diagnostics,
        repairReport:
          error.repairReport ?? cutter?.diagnostics?.repairReport ?? null,
      },
    })
  }
}
