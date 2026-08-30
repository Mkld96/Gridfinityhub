import { strict as assert } from 'node:assert'
import { describe, it } from 'node:test'
import * as THREE from 'three'
import {
  buildSignedDistanceField,
  meshFromSolidMarchingCubes,
} from './voxelMarchingCubes.js'
import { analyzeVoxelShellTopology } from './voxelMeshTopology.js'

function index3(x, y, z, ny, nz) {
  return x * ny * nz + y * nz + z
}

describe('voxelMarchingCubes', () => {
  it('builds a watertight sphere-like shell from a solid ball field', () => {
    const nx = 24
    const ny = 24
    const nz = 24
    const cellSize = 1
    const origin = new THREE.Vector3(-12, -12, -12)
    const gridInfo = { origin, cellSize, nx, ny, nz }
    const solid = new Uint8Array(nx * ny * nz)
    const center = 12

    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        for (let z = 0; z < nz; z += 1) {
          const dx = x - center
          const dy = y - center
          const dz = z - center
          if (dx * dx + dy * dy + dz * dz <= 8 * 8) {
            solid[index3(x, y, z, ny, nz)] = 1
          }
        }
      }
    }

    const sdf = buildSignedDistanceField(solid, gridInfo)
    assert.ok(sdf[index3(center, center, center, ny, nz)] < 0)
    assert.ok(sdf[index3(2, center, center, ny, nz)] > 0)

    const geometry = meshFromSolidMarchingCubes(solid, gridInfo, cellSize)
    const topology = analyzeVoxelShellTopology(geometry)

    assert.ok(topology.triangleCount > 100)
    assert.equal(topology.boundaryEdgeCount, 0)
    assert.equal(topology.nonManifoldEdgeCount, 0)
    assert.equal(topology.degenerateTriangleCount, 0)
    assert.equal(topology.duplicateTriangleCount, 0)

    const orientation = geometry.userData.solidOrientation
    assert.equal(orientation.flippedTriangleWinding, true)
    assert.ok(orientation.signedVolumeMm3 > 0)

    geometry.dispose()
  })
})
