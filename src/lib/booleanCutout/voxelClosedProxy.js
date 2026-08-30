import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import {
  analyzeVoxelShellTopology,
} from './voxelMeshTopology.js'
import { meshFromSolidMarchingCubes } from './voxelMarchingCubes.js'

const _v0 = new THREE.Vector3()
const _v1 = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _edge1 = new THREE.Vector3()
const _edge2 = new THREE.Vector3()
const _point = new THREE.Vector3()
const _normal = new THREE.Vector3()

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function index3(x, y, z, ny, nz) {
  return x * ny * nz + y * nz + z
}

function triangleBounds(v0, v1, v2, origin, cellSize, ny, nz) {
  const minX = Math.floor(Math.min(v0.x, v1.x, v2.x) / cellSize)
  const minY = Math.floor(Math.min(v0.y, v1.y, v2.y) / cellSize)
  const minZ = Math.floor(Math.min(v0.z, v1.z, v2.z) / cellSize)
  const maxX = Math.ceil(Math.max(v0.x, v1.x, v2.x) / cellSize)
  const maxY = Math.ceil(Math.max(v0.y, v1.y, v2.y) / cellSize)
  const maxZ = Math.ceil(Math.max(v0.z, v1.z, v2.z) / cellSize)
  return {
    minX: clamp(minX, 0, origin.nx - 1),
    minY: clamp(minY, 0, origin.ny - 1),
    minZ: clamp(minZ, 0, origin.nz - 1),
    maxX: clamp(maxX, 0, origin.nx - 1),
    maxY: clamp(maxY, 0, origin.ny - 1),
    maxZ: clamp(maxZ, 0, origin.nz - 1),
  }
}

function pointTriangleDistance(point, a, b, c) {
  _edge1.subVectors(b, a)
  _edge2.subVectors(c, a)
  _normal.crossVectors(_edge1, _edge2)
  const denom = _normal.lengthSq()
  if (denom <= 1e-12) {
    return point.distanceTo(a)
  }
  _normal.multiplyScalar(1 / Math.sqrt(denom))
  const dist = _normal.dot(_edge1.copy(a).sub(point))
  _point.copy(point).addScaledVector(_normal, dist)
  return _point.distanceTo(point)
}

function markSurfaceVoxels(
  grid,
  geometry,
  gridInfo,
  cellSize,
  { surfaceThresholdFactor = 0.75, stageTimings = null } = {},
) {
  const position = geometry.attributes.position
  const index = geometry.getIndex()
  const triangleCount = index ? index.count / 3 : position.count / 3
  const threshold = cellSize * surfaceThresholdFactor
  let rasterizationCellTests = 0

  for (let tri = 0; tri < triangleCount; tri += 1) {
    const ia = index ? index.getX(tri * 3) : tri * 3
    const ib = index ? index.getX(tri * 3 + 1) : tri * 3 + 1
    const ic = index ? index.getX(tri * 3 + 2) : tri * 3 + 2

    _v0.fromBufferAttribute(position, ia).sub(gridInfo.origin)
    _v1.fromBufferAttribute(position, ib).sub(gridInfo.origin)
    _v2.fromBufferAttribute(position, ic).sub(gridInfo.origin)

    const bounds = triangleBounds(_v0, _v1, _v2, gridInfo, cellSize, gridInfo.ny, gridInfo.nz)

    for (let x = bounds.minX; x <= bounds.maxX; x += 1) {
      for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
        for (let z = bounds.minZ; z <= bounds.maxZ; z += 1) {
          rasterizationCellTests += 1
          _point.set(
            (x + 0.5) * cellSize,
            (y + 0.5) * cellSize,
            (z + 0.5) * cellSize,
          )
          const distance = pointTriangleDistance(_point, _v0, _v1, _v2)
          if (distance <= threshold) {
            grid[index3(x, y, z, gridInfo.ny, gridInfo.nz)] = 1
          }
        }
      }
    }
  }

  if (stageTimings) {
    stageTimings.rasterizationCellTests = rasterizationCellTests
    stageTimings.rasterizationTriangleCount = triangleCount
  }
}

function dilateGrid(grid, gridInfo, iterations = 1) {
  let current = grid
  for (let pass = 0; pass < iterations; pass += 1) {
    const next = new Uint8Array(current)
    for (let x = 0; x < gridInfo.nx; x += 1) {
      for (let y = 0; y < gridInfo.ny; y += 1) {
        for (let z = 0; z < gridInfo.nz; z += 1) {
          const idx = index3(x, y, z, gridInfo.ny, gridInfo.nz)
          if (current[idx]) {
            next[idx] = 1
            continue
          }
          let neighbor = false
          for (let dx = -1; dx <= 1 && !neighbor; dx += 1) {
            for (let dy = -1; dy <= 1 && !neighbor; dy += 1) {
              for (let dz = -1; dz <= 1 && !neighbor; dz += 1) {
                if (dx === 0 && dy === 0 && dz === 0) {
                  continue
                }
                const nx = x + dx
                const ny = y + dy
                const nz = z + dz
                if (
                  nx < 0 ||
                  ny < 0 ||
                  nz < 0 ||
                  nx >= gridInfo.nx ||
                  ny >= gridInfo.ny ||
                  nz >= gridInfo.nz
                ) {
                  continue
                }
                if (current[index3(nx, ny, nz, gridInfo.ny, gridInfo.nz)]) {
                  neighbor = true
                }
              }
            }
          }
          if (neighbor) {
            next[idx] = 1
          }
        }
      }
    }
    current = next
  }
  return current
}

function floodFillExterior(grid, gridInfo) {
  const exterior = new Uint8Array(grid.length)
  const queue = []

  function enqueue(x, y, z) {
    const idx = index3(x, y, z, gridInfo.ny, gridInfo.nz)
    if (exterior[idx]) {
      return
    }
    exterior[idx] = 1
    queue.push(idx)
  }

  for (let x = 0; x < gridInfo.nx; x += 1) {
    for (let y = 0; y < gridInfo.ny; y += 1) {
      enqueue(x, y, 0)
      enqueue(x, y, gridInfo.nz - 1)
    }
  }
  for (let x = 0; x < gridInfo.nx; x += 1) {
    for (let z = 0; z < gridInfo.nz; z += 1) {
      enqueue(x, 0, z)
      enqueue(x, gridInfo.ny - 1, z)
    }
  }
  for (let y = 0; y < gridInfo.ny; y += 1) {
    for (let z = 0; z < gridInfo.nz; z += 1) {
      enqueue(0, y, z)
      enqueue(gridInfo.nx - 1, y, z)
    }
  }

  while (queue.length > 0) {
    const idx = queue.pop()
    const z = idx % gridInfo.nz
    const y = Math.floor(idx / gridInfo.nz) % gridInfo.ny
    const x = Math.floor(idx / (gridInfo.ny * gridInfo.nz))

    const neighbors = [
      [x - 1, y, z],
      [x + 1, y, z],
      [x, y - 1, z],
      [x, y + 1, z],
      [x, y, z - 1],
      [x, y, z + 1],
    ]

    for (const [nx, ny, nz] of neighbors) {
      if (
        nx < 0 ||
        ny < 0 ||
        nz < 0 ||
        nx >= gridInfo.nx ||
        ny >= gridInfo.ny ||
        nz >= gridInfo.nz
      ) {
        continue
      }
      const nIdx = index3(nx, ny, nz, gridInfo.ny, gridInfo.nz)
      if (exterior[nIdx] || grid[nIdx]) {
        continue
      }
      exterior[nIdx] = 1
      queue.push(nIdx)
    }
  }

  return exterior
}

function solidFromExterior(grid, exterior, gridInfo) {
  const solid = new Uint8Array(grid.length)
  for (let i = 0; i < grid.length; i += 1) {
    solid[i] = grid[i] || (!exterior[i] ? 1 : 0)
  }
  return solid
}

function countSolid(solid) {
  let count = 0
  for (let i = 0; i < solid.length; i += 1) {
    if (solid[i]) {
      count += 1
    }
  }
  return count
}

function applyDilationPolicy(grid, solid, gridInfo, policy) {
  if (policy === 'always') {
    if (countSolid(solid) < 8) {
      return dilateGrid(grid, gridInfo, 2)
    }
    return dilateGrid(solid, gridInfo, 1)
  }

  // selective / none: only dilate degenerate solids; watertight models need no padding
  if (countSolid(solid) < 8) {
    return dilateGrid(grid, gridInfo, 2)
  }
  return solid
}

function buildConvexHullProxy(sourceGeometry) {
  const position = sourceGeometry.attributes.position
  const points = []
  for (let i = 0; i < position.count; i += 1) {
    points.push(new THREE.Vector3().fromBufferAttribute(position, i))
  }
  const geometry = new ConvexGeometry(points)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * Build a voxel exterior solid from triangle soup by flood-filling exterior air.
 * Enclosed internal cavities become solid; concave exterior shape is preserved.
 */
export function buildVoxelExteriorSolidGeometry(
  sourceGeometry,
  {
    resolution = 40,
    allowConvexFallback = true,
    surfaceThresholdFactor = 0.75,
    dilationPolicy = 'always',
    smoothSdf = false,
    smoothPasses = 0,
    stageTimings = null,
  } = {},
) {
  sourceGeometry.computeBoundingBox()
  const box = sourceGeometry.boundingBox
  if (!box) {
    throw new Error('Missing bounding box for voxel exterior solid.')
  }

  const size = new THREE.Vector3()
  box.getSize(size)
  const maxDim = Math.max(size.x, size.y, size.z, 1)
  const cellSize = maxDim / resolution
  const padding = cellSize * 2
  const origin = box.min.clone().subScalar(padding)

  const gridInfo = {
    origin,
    cellSize,
    nx: Math.max(4, Math.ceil((size.x + padding * 2) / cellSize)),
    ny: Math.max(4, Math.ceil((size.y + padding * 2) / cellSize)),
    nz: Math.max(4, Math.ceil((size.z + padding * 2) / cellSize)),
  }

  if (stageTimings) {
    stageTimings.voxelResolution = resolution
    stageTimings.voxelCellSizeMm = cellSize
    stageTimings.voxelCount = gridInfo.nx * gridInfo.ny * gridInfo.nz
    stageTimings.surfaceThresholdFactor = surfaceThresholdFactor
    stageTimings.dilationPolicy = dilationPolicy
  }

  const localGeometry = sourceGeometry.clone()
  let grid = new Uint8Array(gridInfo.nx * gridInfo.ny * gridInfo.nz)

  const surfaceT0 = performance.now()
  markSurfaceVoxels(grid, localGeometry, gridInfo, cellSize, {
    surfaceThresholdFactor,
    stageTimings,
  })
  if (stageTimings) {
    stageTimings.voxelSurfaceMarkingMs = performance.now() - surfaceT0
  }
  localGeometry.dispose()

  const floodT0 = performance.now()
  const exterior = floodFillExterior(grid, gridInfo)
  if (stageTimings) {
    stageTimings.exteriorFloodFillMs = performance.now() - floodT0
  }

  let solid = solidFromExterior(grid, exterior, gridInfo)
  solid = applyDilationPolicy(grid, solid, gridInfo, dilationPolicy)

  const extractT0 = performance.now()
  let geometry = meshFromSolidMarchingCubes(solid, gridInfo, cellSize, {
    smoothSdf,
    smoothPasses,
  })
  if (stageTimings) {
    stageTimings.voxelMeshExtractionMs = performance.now() - extractT0
    stageTimings.voxelMeshExtractionMethod = 'sdf-marching-cubes'
    stageTimings.sdfSmoothingMethod =
      geometry.userData.sdfSmoothingMethod ?? 'none'
    stageTimings.sdfSmoothingIterations =
      geometry.userData.sdfSmoothingIterations ?? 0
    stageTimings.voxelShellTopology = analyzeVoxelShellTopology(geometry)
    stageTimings.outerShellSolidOrientationFlipped =
      geometry.userData.solidOrientation?.flippedTriangleWinding ?? false
    stageTimings.outerShellSignedVolumeMm3 =
      geometry.userData.solidOrientation?.signedVolumeMm3 ?? null
  }
  if (geometry.attributes.position.count < 12) {
    geometry.dispose()
    if (allowConvexFallback) {
      return buildConvexHullProxy(sourceGeometry)
    }
    const error = new Error(
      'Could not derive an outer-shell solid from this mesh.',
    )
    error.code = 'OUTER_SHELL_SOLIDIFICATION_FAILED'
    throw error
  }
  return geometry
}

/**
 * Build a closed editor-only proxy from tolerant baked source geometry.
 */
export function buildVoxelClosedProxy(sourceGeometry, { resolution = 40 } = {}) {
  return buildVoxelExteriorSolidGeometry(sourceGeometry, {
    resolution,
    allowConvexFallback: true,
  })
}

export function buildConvexFallbackProxy(sourceGeometry) {
  return buildConvexHullProxy(sourceGeometry)
}
