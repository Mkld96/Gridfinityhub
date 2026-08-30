import * as THREE from 'three'
import Module from 'manifold-3d'
import { prepareCutterMeshFromGeometry } from '../src/lib/booleanCutout/prepareCutterMeshForManifold.js'
import { analyzeTriangleMeshEdges } from '../src/lib/booleanCutout/cutterMeshDiagnostics.js'
import { buildOuterShellCutterGeometry } from '../src/lib/booleanCutout/outerShellCutter.js'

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
  const merged = mergeGeometries([outer, inner])
  outer.dispose()
  inner.dispose()
  return merged
}

function hollowBox(outerSize, wallThickness) {
  const outer = new THREE.BoxGeometry(outerSize, outerSize, outerSize)
  const inner = new THREE.BoxGeometry(
    outerSize - wallThickness * 2,
    outerSize - wallThickness * 2,
    outerSize - wallThickness * 2,
  )
  flipWinding(inner)
  const merged = mergeGeometries([outer, inner])
  outer.dispose()
  inner.dispose()
  return merged
}

function countComponents(triVerts) {
  const adj = new Map()
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, new Set())
    adj.get(a).add(b)
  }
  for (let t = 0; t < triVerts.length; t += 3) {
    const a = triVerts[t]
    const b = triVerts[t + 1]
    const c = triVerts[t + 2]
    link(a, b)
    link(b, a)
    link(b, c)
    link(c, b)
    link(c, a)
    link(a, c)
  }
  const seen = new Set()
  let components = 0
  for (const start of adj.keys()) {
    if (seen.has(start)) continue
    components += 1
    const queue = [start]
    seen.add(start)
    while (queue.length > 0) {
      const vertex = queue.pop()
      for (const neighbor of adj.get(vertex) ?? []) {
        if (!seen.has(neighbor)) {
          seen.add(neighbor)
          queue.push(neighbor)
        }
      }
    }
  }
  return components
}

function analyzeMesh(triVerts, vertProperties) {
  const edges = analyzeTriangleMeshEdges(triVerts)
  let degenerateTriangleCount = 0
  let duplicateTriangleCount = 0
  let oppositeWindingDuplicateCount = 0
  const triSet = new Map()
  const areaEps = 1e-8

  for (let t = 0; t < triVerts.length; t += 3) {
    const ia = triVerts[t]
    const ib = triVerts[t + 1]
    const ic = triVerts[t + 2]
    const ax = vertProperties[ia * 3]
    const ay = vertProperties[ia * 3 + 1]
    const az = vertProperties[ia * 3 + 2]
    const bx = vertProperties[ib * 3]
    const by = vertProperties[ib * 3 + 1]
    const bz = vertProperties[ib * 3 + 2]
    const cx = vertProperties[ic * 3]
    const cy = vertProperties[ic * 3 + 1]
    const cz = vertProperties[ic * 3 + 2]
    const ex1 = bx - ax
    const ey1 = by - ay
    const ez1 = bz - az
    const ex2 = cx - ax
    const ey2 = cy - ay
    const ez2 = cz - az
    const cpx = ey1 * ez2 - ez1 * ey2
    const cpy = ez1 * ex2 - ex1 * ez2
    const cpz = ex1 * ey2 - ey1 * ex2
    if (cpx * cpx + cpy * cpy + cpz * cpz < areaEps) {
      degenerateTriangleCount += 1
    }
    const sortedKey = [ia, ib, ic].sort((a, b) => a - b).join(',')
    const orientedKey = `${ia},${ib},${ic}`
    if (triSet.has(sortedKey)) {
      duplicateTriangleCount += 1
      if (triSet.get(sortedKey) !== orientedKey) {
        oppositeWindingDuplicateCount += 1
      }
    } else {
      triSet.set(sortedKey, orientedKey)
    }
  }

  return {
    vertexCount: vertProperties.length / 3,
    triangleCount: triVerts.length / 3,
    ...edges,
    degenerateTriangleCount,
    duplicateTriangleCount,
    oppositeWindingDuplicateCount,
    disconnectedComponentCount: countComponents(triVerts),
  }
}

async function tryManifold(prepared) {
  const wasm = await Module()
  wasm.setup()
  const mesh = new wasm.Mesh({
    numProp: 3,
    triVerts: prepared.triVerts,
    vertProperties: prepared.vertProperties,
  })
  if (typeof mesh.merge === 'function') {
    mesh.merge()
  }
  try {
    const manifold = new wasm.Manifold(mesh)
    const status = manifold.status?.()
    manifold.delete?.()
    return status ?? 'NoError'
  } catch (error) {
    return error.code ?? error.message
  }
}

async function diagnose(label, sourceGeometry) {
  const { geometry: shellGeometry, diagnostics } = buildOuterShellCutterGeometry(
    sourceGeometry,
  )

  const rawTri = new Uint32Array(shellGeometry.getIndex().count)
  for (let i = 0; i < rawTri.length; i += 1) {
    rawTri[i] = shellGeometry.getIndex().getX(i)
  }
  const rawPos = shellGeometry.getAttribute('position').array
  const rawStats = analyzeMesh(rawTri, rawPos)

  const prepared = prepareCutterMeshFromGeometry(shellGeometry)
  const prepStats = analyzeMesh(prepared.triVerts, prepared.vertProperties)
  const manifoldStatus = await tryManifold(prepared)

  console.log(`\n=== ${label} ===`)
  console.log('quality', diagnostics.outerShellQuality)
  console.log('RAW', rawStats)
  console.log('PREP', prepStats)
  console.log('Manifold', manifoldStatus)

  shellGeometry.dispose()
  sourceGeometry.dispose()
}

await diagnose('hollow sphere', hollowSphere())
await diagnose('hollow box', hollowBox(40, 2))
await diagnose('solid cube', new THREE.BoxGeometry(20, 20, 20))
