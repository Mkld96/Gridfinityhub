import * as THREE from 'three'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Module from 'manifold-3d'
import { buildOuterShellCutterGeometry } from '../src/lib/booleanCutout/outerShellCutter.js'
import { buildVoxelExteriorSolidGeometry } from '../src/lib/booleanCutout/voxelClosedProxy.js'
import { prepareCutterMeshFromGeometry } from '../src/lib/booleanCutout/prepareCutterMeshForManifold.js'
import { computeMeshSignedVolumeMm3 } from '../src/lib/gridfinity/blankBody/meshMeshSummary.js'
import { loadStlFromArrayBuffer } from '../src/lib/loadStlFromArrayBuffer.js'
import {
  OUTER_SHELL_SURFACE_THRESHOLD,
  OUTER_SHELL_MIN_RESOLUTION,
} from '../src/lib/booleanCutout/outerShellCutter.js'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

function flipWinding(geometry) {
  const index = geometry.getIndex()
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    const b = index.getX(i + 1)
    const c = index.getX(i + 2)
    index.setXYZ(i, a, c, b)
  }
}

function mergeGeometries(geometries) {
  let totalVertices = 0
  let totalIndices = 0
  for (const geometry of geometries) {
    totalVertices += geometry.getAttribute('position').count
    const index = geometry.getIndex()
    totalIndices += index ? index.count : geometry.getAttribute('position').count
  }
  const positions = new Float32Array(totalVertices * 3)
  const indices = new Uint32Array(totalIndices)
  let vertexOffset = 0
  let indexOffset = 0
  let vertexBase = 0
  for (const geometry of geometries) {
    const position = geometry.getAttribute('position')
    for (let i = 0; i < position.count; i += 1) {
      const target = (vertexOffset + i) * 3
      positions[target] = position.getX(i)
      positions[target + 1] = position.getY(i)
      positions[target + 2] = position.getZ(i)
    }
    const index = geometry.getIndex()
    if (index) {
      for (let i = 0; i < index.count; i += 1) {
        indices[indexOffset + i] = index.getX(i) + vertexBase
      }
    }
    vertexBase += position.count
    vertexOffset += position.count
    indexOffset += index ? index.count : position.count
  }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setIndex(new THREE.BufferAttribute(indices, 1))
  return merged
}

function hollowSphere(r = 20, wall = 2, seg = 48) {
  const outer = new THREE.SphereGeometry(r, seg, seg)
  const inner = new THREE.SphereGeometry(r - wall, seg, seg)
  flipWinding(inner)
  return mergeGeometries([outer, inner])
}

function hollowTube(outerR = 12, innerR = 8, height = 40, seg = 48) {
  const outer = new THREE.CylinderGeometry(outerR, outerR, height, seg)
  const inner = new THREE.CylinderGeometry(innerR, innerR, height + 2, seg)
  flipWinding(inner)
  return mergeGeometries([outer, inner])
}

function ocarinaProxy() {
  const bulb = new THREE.SphereGeometry(18, 40, 40)
  const chamber = new THREE.SphereGeometry(12, 32, 32)
  chamber.translate(0, 0, 8)
  flipWinding(chamber)
  return mergeGeometries([bulb, chamber])
}

function sphereRadialDeviation(prepared, expectedRadius = 20) {
  const verts = prepared.vertProperties
  let sum = 0
  let count = 0
  for (let i = 0; i < verts.length; i += 3) {
    const r = Math.hypot(verts[i], verts[i + 1], verts[i + 2])
    sum += Math.abs(r - expectedRadius)
    count += 1
  }
  return count > 0 ? sum / count : null
}

async function tryManifold(prepared) {
  const wasm = await Module()
  wasm.setup()
  const mesh = new wasm.Mesh({
    numProp: 3,
    triVerts: prepared.triVerts,
    vertProperties: prepared.vertProperties,
  })
  mesh.merge?.()
  try {
    const manifold = new wasm.Manifold(mesh)
    const status = manifold.status?.()
    manifold.delete?.()
    return status ?? 'NoError'
  } catch (error) {
    return error.code ?? error.message
  }
}

async function benchmarkCase(label, sourceGeometry, { expectedSphereRadius = null } = {}) {
  const oldResolution = 72
  const oldShell = buildVoxelExteriorSolidGeometry(sourceGeometry.clone(), {
    resolution: oldResolution,
    allowConvexFallback: false,
    surfaceThresholdFactor: OUTER_SHELL_SURFACE_THRESHOLD,
    dilationPolicy: 'selective',
    smoothSdf: true,
    smoothPasses: 1,
  })
  const oldPrepared = prepareCutterMeshFromGeometry(oldShell)
  oldShell.dispose()

  const { geometry, diagnostics } = buildOuterShellCutterGeometry(sourceGeometry)
  const prepared = prepareCutterMeshFromGeometry(geometry)
  const quality = diagnostics.outerShellQuality
  const manifoldStatus = await tryManifold(prepared)

  const row = {
    label,
    oldResolution,
    oldCellSizeMm: 40 / oldResolution,
    newResolution: quality.chosenResolution,
    newCellSizeMm: quality.voxelCellSizeMm,
    oldTriangleCount: oldPrepared.triVerts.length / 3,
    newTriangleCount: quality.finalTriangleCount,
    smoothingMethod: quality.smoothingMethod,
    smoothingIterations: quality.smoothingIterations,
    signedVolumeMm3: computeMeshSignedVolumeMm3(prepared),
    manifoldStatus,
    clampedByBudget: quality.clampedByBudget,
  }

  if (expectedSphereRadius != null) {
    row.oldRadialDeviationMm = sphereRadialDeviation(oldPrepared, expectedSphereRadius)
    row.newRadialDeviationMm = sphereRadialDeviation(prepared, expectedSphereRadius)
  }

  geometry.dispose()
  sourceGeometry.dispose()
  return row
}

const cases = [
  ['hollow sphere', hollowSphere(), { expectedSphereRadius: 20 }],
  ['hollow tube', hollowTube()],
  ['ocarina proxy', ocarinaProxy()],
  ['cube', new THREE.BoxGeometry(40, 40, 40)],
]

const hammerPath = join(repoRoot, 'tmp-diagnose/hammer.stl')
if (existsSync(hammerPath)) {
  try {
    const stat = readFileSync(hammerPath)
    if (stat.byteLength <= 4 * 1024 * 1024) {
      const loaded = loadStlFromArrayBuffer(stat.buffer, 'hammer.stl')
      cases.push(['hammer', loaded.geometry])
    }
  } catch {
    // Skip oversized or unreadable hammer fixtures in local benchmark runs.
  }
}

console.log('Outer-shell quality benchmark (old=res72+smooth, new=adaptive+no-smooth)\n')
for (const [label, geometry, options] of cases) {
  const row = await benchmarkCase(label, geometry, options ?? {})
  console.log(`=== ${label} ===`)
  console.log(row)
  console.log('')
}
