import Module from 'manifold-3d'
import { buildGridfinityBlankBodyWithDiagnostics } from '../src/lib/gridfinity/blankBody/buildGridfinityBlankBodyManifold.js'
import { createAxisAlignedBox } from '../src/lib/gridfinity/blankBody/manifoldBox.js'
import {
  assertClosedMeshSummary,
  summarizeManifoldMesh,
} from '../src/lib/gridfinity/blankBody/meshMeshSummary.js'

const wasm = await Module()
wasm.setup()

function blankParams(gridX, gridY) {
  const widthMm = gridX * 42
  const depthMm = gridY * 42
  const baseHeightMm = 7
  const wallHeightMm = 20
  const lipHeightMm = 4
  return {
    type: 'gridfinity',
    blankGenerator: 'gridfinity-v2',
    gridX,
    gridY,
    widthMm,
    depthMm,
    baseHeightMm,
    wallHeightMm,
    lipHeightMm,
    heightMm: baseHeightMm + wallHeightMm + lipHeightMm,
  }
}

function runCase(label, params) {
  const { manifold, diagnostics } = buildGridfinityBlankBodyWithDiagnostics(
    wasm,
    params,
  )

  if (diagnostics.connectedComponentCount !== 1) {
    throw new Error(
      `${label}: blank expected 1 component, got ${diagnostics.connectedComponentCount}`,
    )
  }

  const cutter = createAxisAlignedBox(wasm, 10, 10, 10, 0, params.baseHeightMm + 5, 0)
  const result = manifold.subtract(cutter)
  const summary = summarizeManifoldMesh(result.getMesh())
  assertClosedMeshSummary(summary, `${label} boolean result`)

  cutter.delete?.()
  result.delete?.()
  manifold.delete?.()

  console.log(`${label}: OK`, {
    connectedComponentCount: diagnostics.connectedComponentCount,
    undersideProductionFoot: diagnostics.footPlacement?.feet?.length,
    booleanTriangles: summary.triangleCount,
    boundaryEdges: summary.boundaryEdgeCount,
  })
}

for (const [gridX, gridY] of [
  [1, 1],
  [2, 2],
  [3, 2],
]) {
  runCase(`${gridX}x${gridY}`, blankParams(gridX, gridY))
}

console.log('All underside fallback checks passed.')
