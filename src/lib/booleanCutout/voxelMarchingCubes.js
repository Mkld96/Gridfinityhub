import * as THREE from 'three'
import { edgeTable, triTable } from 'three/examples/jsm/objects/MarchingCubes.js'
import { cleanVoxelShellGeometry, ensurePositiveSolidOrientation } from './voxelMeshTopology.js'

/** Paul Bourke / Three.js corner bit masks for cube vertices. */
const CORNER_BITS = [1, 2, 4, 8, 16, 32, 64, 128]

const CORNER_OFFSETS = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
]

const EDGE_CORNERS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 0],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 4],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
]

function index3(x, y, z, ny, nz) {
  return x * ny * nz + y * nz + z
}

/**
 * Approximate signed distance field from a binary solid grid.
 * Negative inside solid, positive outside; zero at the boundary.
 */
export function buildSignedDistanceField(solid, gridInfo) {
  const { nx, ny, nz } = gridInfo
  const count = nx * ny * nz
  const INF = 1e6
  const distOutside = new Float32Array(count)
  const distInside = new Float32Array(count)

  for (let i = 0; i < count; i += 1) {
    if (solid[i]) {
      distOutside[i] = 0
      distInside[i] = INF
    } else {
      distOutside[i] = INF
      distInside[i] = 0
    }
  }

  const neighbors = [
    [1, 0, 0, 1],
    [-1, 0, 0, 1],
    [0, 1, 0, 1],
    [0, -1, 0, 1],
    [0, 0, 1, 1],
    [0, 0, -1, 1],
    [1, 1, 0, 1.414213562],
    [1, -1, 0, 1.414213562],
    [-1, 1, 0, 1.414213562],
    [-1, -1, 0, 1.414213562],
    [1, 0, 1, 1.414213562],
    [1, 0, -1, 1.414213562],
    [-1, 0, 1, 1.414213562],
    [-1, 0, -1, 1.414213562],
    [0, 1, 1, 1.414213562],
    [0, 1, -1, 1.414213562],
    [0, -1, 1, 1.414213562],
    [0, -1, -1, 1.414213562],
  ]

  for (let pass = 0; pass < 2; pass += 1) {
    const xStart = pass === 0 ? 0 : nx - 1
    const xEnd = pass === 0 ? nx : -1
    const xStep = pass === 0 ? 1 : -1
    const yStart = pass === 0 ? 0 : ny - 1
    const yEnd = pass === 0 ? ny : -1
    const yStep = pass === 0 ? 1 : -1
    const zStart = pass === 0 ? 0 : nz - 1
    const zEnd = pass === 0 ? nz : -1
    const zStep = pass === 0 ? 1 : -1

    for (let x = xStart; x !== xEnd; x += xStep) {
      for (let y = yStart; y !== yEnd; y += yStep) {
        for (let z = zStart; z !== zEnd; z += zStep) {
          const idx = index3(x, y, z, ny, nz)
          for (const [dx, dy, dz, weight] of neighbors) {
            const nx0 = x + dx
            const ny0 = y + dy
            const nz0 = z + dz
            if (
              nx0 < 0 ||
              ny0 < 0 ||
              nz0 < 0 ||
              nx0 >= nx ||
              ny0 >= ny ||
              nz0 >= nz
            ) {
              continue
            }
            const nIdx = index3(nx0, ny0, nz0, ny, nz)
            distOutside[idx] = Math.min(
              distOutside[idx],
              distOutside[nIdx] + weight,
            )
            distInside[idx] = Math.min(
              distInside[idx],
              distInside[nIdx] + weight,
            )
          }
        }
      }
    }
  }

  const sdf = new Float32Array(count)
  for (let i = 0; i < count; i += 1) {
    sdf[i] = distOutside[i] - distInside[i]
  }
  return sdf
}

/** Light SDF smoothing near the surface reduces voxel stair-stepping before isosurface extraction. */
function smoothSignedDistanceField(sdf, gridInfo, { bandRadius = 2, passes = 1 } = {}) {
  const { nx, ny, nz } = gridInfo
  let current = sdf
  let next = new Float32Array(sdf.length)
  const margin = 2

  for (let pass = 0; pass < passes; pass += 1) {
    for (let x = 0; x < nx; x += 1) {
      for (let y = 0; y < ny; y += 1) {
        for (let z = 0; z < nz; z += 1) {
          const idx = index3(x, y, z, ny, nz)
          if (
            Math.abs(current[idx]) > bandRadius ||
            x < margin ||
            y < margin ||
            z < margin ||
            x >= nx - margin ||
            y >= ny - margin ||
            z >= nz - margin
          ) {
            next[idx] = current[idx]
            continue
          }

          let sum = 0
          let count = 0
          for (let dx = -1; dx <= 1; dx += 1) {
            for (let dy = -1; dy <= 1; dy += 1) {
              for (let dz = -1; dz <= 1; dz += 1) {
                const nx0 = x + dx
                const ny0 = y + dy
                const nz0 = z + dz
                if (
                  nx0 < 0 ||
                  ny0 < 0 ||
                  nz0 < 0 ||
                  nx0 >= nx ||
                  ny0 >= ny ||
                  nz0 >= nz
                ) {
                  continue
                }
                sum += current[index3(nx0, ny0, nz0, ny, nz)]
                count += 1
              }
            }
          }
          next[idx] = sum / count
        }
      }
    }
    const swap = current
    current = next
    next = swap
  }

  return current
}

function sampleField(field, gridInfo, x, y, z) {
  if (
    x < 0 ||
    y < 0 ||
    z < 0 ||
    x >= gridInfo.nx ||
    y >= gridInfo.ny ||
    z >= gridInfo.nz
  ) {
    return 1
  }
  return field[index3(x, y, z, gridInfo.ny, gridInfo.nz)]
}

function interpolateEdge(
  positions,
  edgeVertices,
  x,
  y,
  z,
  edge,
  values,
  gridInfo,
  cellSize,
  isoLevel,
) {
  const [c0, c1] = EDGE_CORNERS[edge]
  const [dx0, dy0, dz0] = CORNER_OFFSETS[c0]
  const [dx1, dy1, dz1] = CORNER_OFFSETS[c1]
  const v0 = values[c0]
  const v1 = values[c1]

  let t = 0.5
  if (Math.abs(v1 - v0) > 1e-8) {
    t = (isoLevel - v0) / (v1 - v0)
  }
  t = Math.min(1, Math.max(0, t))

  const px =
    gridInfo.origin.x + (x + dx0 + t * (dx1 - dx0)) * cellSize
  const py =
    gridInfo.origin.y + (y + dy0 + t * (dy1 - dy0)) * cellSize
  const pz =
    gridInfo.origin.z + (z + dz0 + t * (dz1 - dz0)) * cellSize

  const edgeKey = packGlobalEdgeKey(
    x + dx0,
    y + dy0,
    z + dz0,
    x + dx1,
    y + dy1,
    z + dz1,
    gridInfo,
  )
  if (edgeVertices.has(edgeKey)) {
    return edgeVertices.get(edgeKey)
  }

  positions.push(px, py, pz)
  const index = positions.length / 3 - 1
  edgeVertices.set(edgeKey, index)
  return index
}

function packGlobalEdgeKey(gx0, gy0, gz0, gx1, gy1, gz1, gridInfo) {
  const strideY = gridInfo.nz + 2
  const strideX = (gridInfo.ny + 2) * strideY
  const k0 = gx0 * strideX + gy0 * strideY + gz0
  const k1 = gx1 * strideX + gy1 * strideY + gz1
  return k0 < k1 ? k0 * 1_000_000_003 + k1 : k1 * 1_000_000_003 + k0
}

/**
 * Extract a smooth closed surface from a binary solid voxel field via SDF + marching cubes.
 */
export function meshFromSolidMarchingCubes(
  solid,
  gridInfo,
  cellSize,
  {
    isoLevel = 0,
    smoothSdf = false,
    smoothPasses = 0,
    smoothBandRadius = 1.5,
  } = {},
) {
  const sdf = buildSignedDistanceField(solid, gridInfo)
  let smoothingMethod = 'none'
  let smoothingIterations = 0
  let field = sdf

  if (smoothSdf && smoothPasses > 0) {
    field = smoothSignedDistanceField(sdf, gridInfo, {
      bandRadius: smoothBandRadius,
      passes: smoothPasses,
    })
    smoothingMethod = 'sdf-box-blur'
    smoothingIterations = smoothPasses
  }

  const positions = []
  const indices = []
  const edgeVertices = new Map()

  for (let x = 0; x < gridInfo.nx - 1; x += 1) {
    for (let y = 0; y < gridInfo.ny - 1; y += 1) {
      for (let z = 0; z < gridInfo.nz - 1; z += 1) {
        const values = new Array(8)
        let cubeIndex = 0
        for (let corner = 0; corner < 8; corner += 1) {
          const [dx, dy, dz] = CORNER_OFFSETS[corner]
          values[corner] = sampleField(field, gridInfo, x + dx, y + dy, z + dz)
          if (values[corner] < isoLevel) {
            cubeIndex |= CORNER_BITS[corner]
          }
        }

        const edgeMask = edgeTable[cubeIndex]
        if (edgeMask === 0) {
          continue
        }

        const cellVertices = new Array(12)
        for (let edge = 0; edge < 12; edge += 1) {
          if (edgeMask & (1 << edge)) {
            cellVertices[edge] = interpolateEdge(
              positions,
              edgeVertices,
              x,
              y,
              z,
              edge,
              values,
              gridInfo,
              cellSize,
              isoLevel,
            )
          }
        }

        const tableOffset = cubeIndex << 4
        for (let i = 0; triTable[tableOffset + i] !== -1; i += 3) {
          indices.push(
            cellVertices[triTable[tableOffset + i]],
            cellVertices[triTable[tableOffset + i + 1]],
            cellVertices[triTable[tableOffset + i + 2]],
          )
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  cleanVoxelShellGeometry(geometry)
  const orientation = ensurePositiveSolidOrientation(geometry)
  geometry.userData.solidOrientation = orientation
  geometry.userData.sdfSmoothingMethod = smoothingMethod
  geometry.userData.sdfSmoothingIterations = smoothingIterations
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
