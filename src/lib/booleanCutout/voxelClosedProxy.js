import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'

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

function markSurfaceVoxels(grid, geometry, gridInfo, cellSize) {
  const position = geometry.attributes.position
  const index = geometry.getIndex()
  const triangleCount = index ? index.count / 3 : position.count / 3

  for (let tri = 0; tri < triangleCount; tri += 1) {
    const ia = index ? index.getX(tri * 3) : tri * 3
    const ib = index ? index.getX(tri * 3 + 1) : tri * 3 + 1
    const ic = index ? index.getX(tri * 3 + 2) : tri * 3 + 2

    _v0.fromBufferAttribute(position, ia).sub(gridInfo.origin)
    _v1.fromBufferAttribute(position, ib).sub(gridInfo.origin)
    _v2.fromBufferAttribute(position, ic).sub(gridInfo.origin)

    const bounds = triangleBounds(_v0, _v1, _v2, gridInfo, cellSize, gridInfo.ny, gridInfo.nz)
    const threshold = cellSize * 0.75

    for (let x = bounds.minX; x <= bounds.maxX; x += 1) {
      for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
        for (let z = bounds.minZ; z <= bounds.maxZ; z += 1) {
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

function meshFromSolidVoxels(solid, gridInfo, cellSize) {
  const positions = []
  const indices = []
  const vertexIndex = new Map()

  function addVertex(x, y, z) {
    const key = `${x},${y},${z}`
    if (vertexIndex.has(key)) {
      return vertexIndex.get(key)
    }
    positions.push(
      gridInfo.origin.x + x * cellSize,
      gridInfo.origin.y + y * cellSize,
      gridInfo.origin.z + z * cellSize,
    )
    const index = positions.length / 3 - 1
    vertexIndex.set(key, index)
    return index
  }

  function pushFace(x, y, z, axis, direction) {
    const corners =
      axis === 'x'
        ? direction > 0
          ? [
              [x + 1, y, z],
              [x + 1, y + 1, z],
              [x + 1, y + 1, z + 1],
              [x + 1, y, z + 1],
            ]
          : [
              [x, y, z + 1],
              [x, y + 1, z + 1],
              [x, y + 1, z],
              [x, y, z],
            ]
        : axis === 'y'
          ? direction > 0
            ? [
                [x, y + 1, z],
                [x + 1, y + 1, z],
                [x + 1, y + 1, z + 1],
                [x, y + 1, z + 1],
              ]
            : [
                [x, y, z + 1],
                [x + 1, y, z + 1],
                [x + 1, y, z],
                [x, y, z],
              ]
          : direction > 0
            ? [
                [x, y, z + 1],
                [x + 1, y, z + 1],
                [x + 1, y + 1, z + 1],
                [x, y + 1, z + 1],
              ]
            : [
                [x + 1, y + 1, z],
                [x + 1, y, z],
                [x, y, z],
                [x, y + 1, z],
              ]

    const a = addVertex(...corners[0])
    const b = addVertex(...corners[1])
    const c = addVertex(...corners[2])
    const d = addVertex(...corners[3])
    if (direction > 0) {
      indices.push(a, b, c, a, c, d)
    } else {
      indices.push(a, c, b, a, d, c)
    }
  }

  function isSolid(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= gridInfo.nx || y >= gridInfo.ny || z >= gridInfo.nz) {
      return false
    }
    return Boolean(solid[index3(x, y, z, gridInfo.ny, gridInfo.nz)])
  }

  for (let x = 0; x < gridInfo.nx; x += 1) {
    for (let y = 0; y < gridInfo.ny; y += 1) {
      for (let z = 0; z < gridInfo.nz; z += 1) {
        if (!isSolid(x, y, z)) {
          continue
        }
        if (!isSolid(x - 1, y, z)) {
          pushFace(x, y, z, 'x', -1)
        }
        if (!isSolid(x + 1, y, z)) {
          pushFace(x, y, z, 'x', 1)
        }
        if (!isSolid(x, y - 1, z)) {
          pushFace(x, y, z, 'y', -1)
        }
        if (!isSolid(x, y + 1, z)) {
          pushFace(x, y, z, 'y', 1)
        }
        if (!isSolid(x, y, z - 1)) {
          pushFace(x, y, z, 'z', -1)
        }
        if (!isSolid(x, y, z + 1)) {
          pushFace(x, y, z, 'z', 1)
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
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
 * Build a closed editor-only proxy from tolerant baked source geometry.
 */
export function buildVoxelClosedProxy(sourceGeometry, { resolution = 40 } = {}) {
  sourceGeometry.computeBoundingBox()
  const box = sourceGeometry.boundingBox
  if (!box) {
    throw new Error('Missing bounding box for voxel proxy.')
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

  const localGeometry = sourceGeometry.clone()
  const positions = localGeometry.attributes.position
  for (let i = 0; i < positions.count; i += 1) {
    _v0.fromBufferAttribute(positions, i).sub(origin)
    positions.setXYZ(i, _v0.x, _v0.y, _v0.z)
  }
  positions.needsUpdate = true

  let grid = new Uint8Array(gridInfo.nx * gridInfo.ny * gridInfo.nz)
  markSurfaceVoxels(grid, localGeometry, gridInfo, cellSize)
  localGeometry.dispose()

  const exterior = floodFillExterior(grid, gridInfo)
  let solid = solidFromExterior(grid, exterior, gridInfo)

  if (countSolid(solid) < 8) {
    solid = dilateGrid(grid, gridInfo, 2)
  } else {
    solid = dilateGrid(solid, gridInfo, 1)
  }

  const geometry = meshFromSolidVoxels(solid, gridInfo, cellSize)
  if (geometry.attributes.position.count < 12) {
    geometry.dispose()
    return buildConvexHullProxy(sourceGeometry)
  }
  return geometry
}

export function buildConvexFallbackProxy(sourceGeometry) {
  return buildConvexHullProxy(sourceGeometry)
}
