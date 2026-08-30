import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import Module from 'manifold-3d'
import * as THREE from 'three'
import { buildBooleanCutoutGenerationFingerprint } from './booleanCutoutGenerationFingerprint.js'
import {
  CutterPreparationErrorCode,
} from './cutterPreparationErrors.js'
import { getOrCreateNormalizedCutterMesh, clearNormalizedCutterCache } from './normalizedCutterCache.js'
import { prepareCutterMeshFromGeometry } from './prepareCutterMeshForManifold.js'
import { resolveOuterShellCutterFromRaw } from './resolveOuterShellCutter.js'
import { buildVoxelExteriorSolidGeometry } from './voxelClosedProxy.js'
import { analyzeVoxelShellTopology } from './voxelMeshTopology.js'
import {
  OUTER_SHELL_CUTTER_RESOLUTION,
  OUTER_SHELL_SURFACE_THRESHOLD,
  buildOuterShellCutterGeometry,
} from './outerShellCutter.js'
import { computeMeshSignedVolumeMm3 } from '../gridfinity/blankBody/meshMeshSummary.js'
import { buildGridfinityBlankJobInput } from './buildGridfinityBlankJobInput.js'
import { inspectBooleanSubtraction } from './booleanSubtractionInspection.js'
import { loadStlFromArrayBuffer } from '../loadStlFromArrayBuffer.js'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const identityQuaternion = new THREE.Quaternion()

async function loadManifold() {
  const wasm = await Module()
  wasm.setup()
  return wasm
}

function assertManifoldAccepts(wasm, prepared, context) {
  const mesh = new wasm.Mesh({
    numProp: 3,
    triVerts: prepared.triVerts,
    vertProperties: prepared.vertProperties,
  })
  if (typeof mesh.merge === 'function') {
    mesh.merge()
  }
  const manifold = new wasm.Manifold(mesh)
  const status = manifold.status?.() ?? 'NoError'
  manifold.delete?.()
  assert.equal(status, 'NoError', `${context}: Manifold status ${status}`)
}

function buildOuterShellPrepared(sourceGeometry) {
  const { geometry } = buildOuterShellCutterGeometry(sourceGeometry)
  const prepared = prepareCutterMeshFromGeometry(geometry)
  geometry.dispose()
  return prepared
}

function equatorialRadiusMeanAbsoluteError(prepared, expectedRadius, zBand = 1.5) {
  const vertices = prepared.vertProperties
  const radii = []
  for (let i = 0; i < vertices.length; i += 3) {
    if (Math.abs(vertices[i + 2]) > zBand) {
      continue
    }
    radii.push(
      Math.hypot(vertices[i], vertices[i + 1], vertices[i + 2]),
    )
  }
  if (radii.length === 0) {
    return null
  }
  return (
    radii.reduce((sum, radius) => sum + Math.abs(radius - expectedRadius), 0) /
    radii.length
  )
}

function axisAlignedNormalFraction(prepared) {
  let axisAligned = 0
  let total = 0
  const vertices = prepared.vertProperties
  for (let t = 0; t < prepared.triVerts.length; t += 3) {
    const ia = prepared.triVerts[t]
    const ib = prepared.triVerts[t + 1]
    const ic = prepared.triVerts[t + 2]
    const ax = vertices[ia * 3]
    const ay = vertices[ia * 3 + 1]
    const az = vertices[ia * 3 + 2]
    const bx = vertices[ib * 3]
    const by = vertices[ib * 3 + 1]
    const bz = vertices[ib * 3 + 2]
    const cx = vertices[ic * 3]
    const cy = vertices[ic * 3 + 1]
    const cz = vertices[ic * 3 + 2]
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay)
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    const length = Math.hypot(nx, ny, nz)
    if (length <= 1e-12) {
      continue
    }
    total += 1
    const absNx = Math.abs(nx / length)
    const absNy = Math.abs(ny / length)
    const absNz = Math.abs(nz / length)
    if (absNx > 0.995 || absNy > 0.995 || absNz > 0.995) {
      axisAligned += 1
    }
  }
  return total > 0 ? axisAligned / total : 0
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
    } else {
      for (let i = 0; i < position.count; i += 1) {
        indices[indexOffset + i] = vertexBase + i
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

function flipWinding(geometry) {
  const index = geometry.getIndex()
  if (!index) {
    return
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    const b = index.getX(i + 1)
    const c = index.getX(i + 2)
    index.setXYZ(i, a, c, b)
  }
  index.needsUpdate = true
}

function hollowBoxGeometry(outerSize, wallThickness) {
  const outer = new THREE.BoxGeometry(outerSize, outerSize, outerSize)
  const innerSize = outerSize - wallThickness * 2
  const inner = new THREE.BoxGeometry(innerSize, innerSize, innerSize)
  flipWinding(inner)
  const merged = mergeGeometries([outer, inner])
  outer.dispose()
  inner.dispose()
  return merged
}

function hollowSphereGeometry(radius = 20, wall = 2, segments = 48) {
  const outer = new THREE.SphereGeometry(radius, segments, segments)
  const inner = new THREE.SphereGeometry(radius - wall, segments, segments)
  flipWinding(inner)
  const merged = mergeGeometries([outer, inner])
  outer.dispose()
  inner.dispose()
  return merged
}

function hollowTubeGeometry(outerRadius = 12, innerRadius = 8, height = 40, segments = 48) {
  const outer = new THREE.CylinderGeometry(outerRadius, outerRadius, height, segments)
  const inner = new THREE.CylinderGeometry(innerRadius, innerRadius, height + 2, segments)
  flipWinding(inner)
  const merged = mergeGeometries([outer, inner])
  outer.dispose()
  inner.dispose()
  return merged
}

/** Enclosed bulb with narrow internal passage — ocarina-like proxy. */
function ocarinaProxyGeometry() {
  const bulb = new THREE.SphereGeometry(18, 40, 40)
  const chamber = new THREE.SphereGeometry(12, 32, 32)
  chamber.translate(-4, 0, 0)
  flipWinding(chamber)
  const neck = new THREE.CylinderGeometry(4, 4, 14, 24)
  neck.rotateZ(Math.PI / 2)
  neck.translate(10, 0, 0)
  flipWinding(neck)
  const merged = mergeGeometries([bulb, chamber, neck])
  bulb.dispose()
  chamber.dispose()
  neck.dispose()
  return merged
}

function uChannelGeometry() {
  const bottom = new THREE.BoxGeometry(30, 4, 16)
  bottom.translate(0, 2, 0)
  const left = new THREE.BoxGeometry(4, 20, 16)
  left.translate(-13, 10, 0)
  const right = new THREE.BoxGeometry(4, 20, 16)
  right.translate(13, 10, 0)
  const merged = mergeGeometries([bottom, left, right])
  bottom.dispose()
  left.dispose()
  right.dispose()
  return merged
}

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

function preparedGeometryFromMesh(prepared) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(prepared.vertProperties, 3),
  )
  geometry.setIndex(new THREE.BufferAttribute(prepared.triVerts, 1))
  geometry.computeBoundingBox()
  return geometry
}

function firstRayHitDistance(prepared, direction) {
  const geometry = preparedGeometryFromMesh(prepared)
  const mesh = new THREE.Mesh(geometry)
  const raycaster = new THREE.Raycaster(
    new THREE.Vector3(0, 0, 0),
    direction.clone().normalize(),
  )
  const hits = raycaster.intersectObject(mesh)
  geometry.dispose()
  return hits[0]?.distance ?? Number.POSITIVE_INFINITY
}

function preparedBoundingBox(prepared) {
  const box = new THREE.Box3()
  const point = new THREE.Vector3()
  for (let i = 0; i < prepared.vertProperties.length; i += 3) {
    point.set(
      prepared.vertProperties[i],
      prepared.vertProperties[i + 1],
      prepared.vertProperties[i + 2],
    )
    box.expandByPoint(point)
  }
  return box
}

describe('outer shell cutout mode', () => {
  it('includes ignoreInternalCavities in generation fingerprint', () => {
    const base = {
      cutoutObjects: [
        {
          id: 'obj-1',
          enabled: true,
          viewRevision: 0,
          meshRevision: 0,
          position: { x: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
        },
      ],
      gridfinitySettings: { gridX: 2, gridY: 2, previewWallHeightMm: 40 },
    }

    const exact = buildBooleanCutoutGenerationFingerprint(base)
    const outerShell = buildBooleanCutoutGenerationFingerprint({
      ...base,
      ignoreInternalCavities: true,
    })
    assert.notEqual(exact, outerShell)
  })

  it('produces equivalent watertight cutters for solid cubes', () => {
    clearNormalizedCutterCache()
    const geometry = new THREE.BoxGeometry(20, 20, 20)

    const exact = getOrCreateNormalizedCutterMesh(
      geometry,
      identityQuaternion,
      'cube-exact',
      0,
      null,
      { ignoreInternalCavities: false },
    )
    const deferred = getOrCreateNormalizedCutterMesh(
      geometry,
      identityQuaternion,
      'cube-shell',
      0,
      null,
      { ignoreInternalCavities: true },
    )
    assert.equal(deferred.deferOuterShell, true)
    const outerShell = resolveOuterShellCutterFromRaw(deferred)

    geometry.dispose()
    assert.equal(exact.diagnostics.boundaryEdgeCount, 0)
    assert.equal(outerShell.diagnostics.boundaryEdgeCount, 0)
    assert.ok(outerShell.diagnostics.ignoreInternalCavities)
    assert.ok(outerShell.diagnostics.outerShellMs >= 0)

    const exactBox = preparedBoundingBox(exact)
    const shellBox = preparedBoundingBox(outerShell)
    const exactSize = exactBox.getSize(new THREE.Vector3())
    const shellSize = shellBox.getSize(new THREE.Vector3())
    assert.ok(Math.abs(exactSize.x - shellSize.x) < 0.75)
    assert.ok(Math.abs(exactSize.y - shellSize.y) < 0.75)
    assert.ok(Math.abs(exactSize.z - shellSize.z) < 0.75)
  })

  it('fills enclosed cavities in hollow boxes while preserving the outer size', () => {
    const hollow = hollowBoxGeometry(40, 2)
    hollow.computeBoundingBox()
    const hollowBox = hollow.boundingBox.clone()

    const exact = prepareCutterMeshFromGeometry(hollow.clone())
    const outerShellGeometry = buildVoxelExteriorSolidGeometry(hollow, {
      resolution: OUTER_SHELL_CUTTER_RESOLUTION,
      allowConvexFallback: false,
      surfaceThresholdFactor: OUTER_SHELL_SURFACE_THRESHOLD,
      dilationPolicy: 'selective',
    })
    const shell = prepareCutterMeshFromGeometry(outerShellGeometry)
    outerShellGeometry.dispose()
    hollow.dispose()

    assert.equal(exact.diagnostics.boundaryEdgeCount, 0)
    assert.equal(shell.diagnostics.boundaryEdgeCount, 0)

    const rayDirection = new THREE.Vector3(1, 0, 0)
    const exactHit = firstRayHitDistance(exact, rayDirection)
    const shellHit = firstRayHitDistance(shell, rayDirection)
    assert.ok(
      shellHit > exactHit + 1,
      'outer shell should fill the enclosed cavity instead of stopping at the inner wall',
    )

    const shellBox = preparedBoundingBox(shell)
    assert.ok(shellBox.min.distanceTo(hollowBox.min) < 1.5)
    assert.ok(shellBox.max.distanceTo(hollowBox.max) < 1.5)
  })

  it('preserves concave exterior channels instead of convex-hull filling them', () => {
    const channel = uChannelGeometry()
    const outerShell = buildVoxelExteriorSolidGeometry(channel, {
      resolution: OUTER_SHELL_CUTTER_RESOLUTION,
      allowConvexFallback: false,
      surfaceThresholdFactor: OUTER_SHELL_SURFACE_THRESHOLD,
      dilationPolicy: 'selective',
    })
    const mesh = new THREE.Mesh(outerShell)
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(0, 12, 0),
      new THREE.Vector3(0, 1, 0),
    )
    const hits = raycaster.intersectObject(mesh)
    channel.dispose()
    outerShell.dispose()

    assert.equal(
      hits.length,
      0,
      'outer shell should leave open concave channels reachable from outside',
    )
  })

  it('still prepares the Hammer STL fixture in outer-shell mode', () => {
    const fileBuffer = readFileSync(join(repoRoot, 'tmp-diagnose/hammer.stl'))
    const arrayBuffer = fileBuffer.buffer.slice(
      fileBuffer.byteOffset,
      fileBuffer.byteOffset + fileBuffer.byteLength,
    )
    const loaded = loadStlFromArrayBuffer(arrayBuffer, 'hammer.stl')
    clearNormalizedCutterCache()

    const deferred = getOrCreateNormalizedCutterMesh(
      loaded.geometry,
      identityQuaternion,
      'hammer-shell',
      0,
      null,
      { ignoreInternalCavities: true },
    )
    const prepared = resolveOuterShellCutterFromRaw(deferred)
    loaded.geometry.dispose()

    assert.ok(prepared.triVerts.length > 0)
    assert.equal(prepared.diagnostics.boundaryEdgeCount, 0)
    assert.equal(prepared.diagnostics.nonManifoldEdgeCount, 0)
  })

  it('fails open meshes cleanly without convex fallback', () => {
    clearNormalizedCutterCache()
    const geometry = openTriangleGeometry()
    const deferred = getOrCreateNormalizedCutterMesh(
      geometry,
      identityQuaternion,
      'open-shell',
      0,
      null,
      { ignoreInternalCavities: true },
    )
    assert.throws(
      () => resolveOuterShellCutterFromRaw(deferred),
      (error) =>
        error.code === CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES,
    )
    geometry.dispose()
  })
})

describe('outer shell voxel manifold acceptance', () => {
  it('A. solid cube produces a valid Manifold cutter', async () => {
    const wasm = await loadManifold()
    const geometry = new THREE.BoxGeometry(20, 20, 20)
    const prepared = buildOuterShellPrepared(geometry)
    const topology = analyzeVoxelShellTopology(preparedGeometryFromMesh(prepared))
    geometry.dispose()

    assert.equal(topology.boundaryEdgeCount, 0)
    assert.equal(topology.nonManifoldEdgeCount, 0)
    assertManifoldAccepts(wasm, prepared, 'solid cube')
  })

  it('B. hollow cube fills cavity and produces a valid Manifold cutter', async () => {
    const wasm = await loadManifold()
    const hollow = hollowBoxGeometry(40, 2)
    const exact = prepareCutterMeshFromGeometry(hollow.clone())
    const prepared = buildOuterShellPrepared(hollow)
    const topology = analyzeVoxelShellTopology(preparedGeometryFromMesh(prepared))
    hollow.dispose()

    assert.equal(topology.boundaryEdgeCount, 0)
    assert.equal(topology.nonManifoldEdgeCount, 0)
    assert.ok(
      firstRayHitDistance(prepared, new THREE.Vector3(1, 0, 0)) >
        firstRayHitDistance(exact, new THREE.Vector3(1, 0, 0)) + 1,
    )
    assertManifoldAccepts(wasm, prepared, 'hollow cube')
  })

  it('C. hollow sphere fills cavity and produces a smooth valid Manifold cutter', async () => {
    const wasm = await loadManifold()
    const hollow = hollowSphereGeometry()
    const { geometry, diagnostics } = buildOuterShellCutterGeometry(hollow)
    const prepared = prepareCutterMeshFromGeometry(geometry)
    const topology = analyzeVoxelShellTopology(preparedGeometryFromMesh(prepared))
    hollow.dispose()
    geometry.dispose()

    assert.equal(topology.boundaryEdgeCount, 0)
    assert.equal(topology.nonManifoldEdgeCount, 0)
    assert.equal(diagnostics.outerShellQuality.smoothingMethod, 'none')
    assert.ok(diagnostics.outerShellQuality.chosenResolution >= 72)
    assert.ok(
      equatorialRadiusMeanAbsoluteError(prepared, 20) < 0.85,
      'adaptive outer-shell resolution should track a cleaner spherical silhouette',
    )
    assert.ok(
      computeMeshSignedVolumeMm3(prepared) > 0,
      'outer-shell cutter must have positive solid volume for boolean subtract',
    )
    assertManifoldAccepts(wasm, prepared, 'hollow sphere')
  })

  it('C2. smooth hollow sphere subtract removes blank volume when placed in bin', async () => {
    const wasm = await loadManifold()
    const hollow = hollowSphereGeometry()
    const { geometry, diagnostics } = buildOuterShellCutterGeometry(hollow)
    const prepared = prepareCutterMeshFromGeometry(geometry)
    hollow.dispose()
    geometry.dispose()

    assert.equal(diagnostics.outerShellSolidOrientationFlipped, true)
    assert.ok(computeMeshSignedVolumeMm3(prepared) > 1000)

    const { block } = buildGridfinityBlankJobInput({
      gridfinitySettings: { gridX: 4, gridY: 4, previewWallHeightMm: 40 },
    })
    const { buildSimpleRectangularBlankManifold } = await import(
      '../gridfinity/blankBody/buildSimpleRectangularBlankManifold.js'
    )
    const blank = buildSimpleRectangularBlankManifold(wasm, block)
    const { Manifold, Mesh } = wasm
    const cutterMesh = new Mesh({
      numProp: 3,
      triVerts: prepared.triVerts,
      vertProperties: prepared.vertProperties,
    })
    cutterMesh.merge?.()
    const cutter = new Manifold(cutterMesh)
    const result = blank.subtract(cutter)
    const inspection = inspectBooleanSubtraction(blank, cutter, result)

    assert.equal(inspection.boundsOverlap, true)
    assert.ok(inspection.removedVolume > 1000)
    assert.ok(inspection.intersectionVolume > 1000)

    blank.delete()
    cutter.delete()
    result.delete()
  })

  it('D. hollow tube fills cavity and produces a valid Manifold cutter', async () => {
    const wasm = await loadManifold()
    const tube = hollowTubeGeometry()
    const prepared = buildOuterShellPrepared(tube)
    const topology = analyzeVoxelShellTopology(preparedGeometryFromMesh(prepared))
    tube.dispose()

    assert.equal(topology.boundaryEdgeCount, 0)
    assert.equal(topology.nonManifoldEdgeCount, 0)
    assertManifoldAccepts(wasm, prepared, 'hollow tube')
  })

  it('E. ocarina proxy preserves outer shape and produces a valid Manifold cutter', async () => {
    const wasm = await loadManifold()
    const proxy = ocarinaProxyGeometry()
    proxy.computeBoundingBox()
    const sourceBox = proxy.boundingBox.clone()
    const prepared = buildOuterShellPrepared(proxy)
    const shellBox = preparedBoundingBox(prepared)
    const topology = analyzeVoxelShellTopology(preparedGeometryFromMesh(prepared))
    proxy.dispose()

    assert.equal(topology.boundaryEdgeCount, 0)
    assert.equal(topology.nonManifoldEdgeCount, 0)
    assert.ok(shellBox.min.distanceTo(sourceBox.min) < 2)
    assert.ok(shellBox.max.distanceTo(sourceBox.max) < 2)
    assertManifoldAccepts(wasm, prepared, 'ocarina proxy')
  })

  it('F. U-channel preserves exterior opening and produces a valid Manifold cutter', async () => {
    const wasm = await loadManifold()
    const channel = uChannelGeometry()
    const outerShell = buildVoxelExteriorSolidGeometry(channel, {
      resolution: OUTER_SHELL_CUTTER_RESOLUTION,
      allowConvexFallback: false,
      surfaceThresholdFactor: OUTER_SHELL_SURFACE_THRESHOLD,
      dilationPolicy: 'selective',
    })
    const topology = analyzeVoxelShellTopology(outerShell)
    const prepared = prepareCutterMeshFromGeometry(outerShell)

    const geometry = preparedGeometryFromMesh(prepared)
    const mesh = new THREE.Mesh(geometry)
    const raycaster = new THREE.Raycaster(
      new THREE.Vector3(0, 12, 0),
      new THREE.Vector3(0, 1, 0),
    )
    const hits = raycaster.intersectObject(mesh)
    channel.dispose()
    outerShell.dispose()
    geometry.dispose()

    assert.equal(topology.boundaryEdgeCount, 0)
    assert.equal(topology.nonManifoldEdgeCount, 0)
    assert.equal(hits.length, 0)
    assertManifoldAccepts(wasm, prepared, 'U-channel')
  })
})
