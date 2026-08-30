import * as THREE from 'three'
import { OUTER_SHELL_MIN_RESOLUTION } from './outerShellResolution.js'
import {
  CutterPreparationErrorCode,
  createCutterPreparationError,
} from './cutterPreparationErrors.js'

/** Conservative first-pass limits — prioritize stability over supporting every large STL. */
export const OUTER_SHELL_MAX_TRIANGLES = 50_000
export const OUTER_SHELL_MAX_VERTICES = 150_000
export const OUTER_SHELL_MAX_FILE_BYTES = 4 * 1024 * 1024
export const OUTER_SHELL_MAX_VOXEL_COUNT = 600_000
export const OUTER_SHELL_MAX_RASTERIZATION_OPS = 25_000_000
export const OUTER_SHELL_MAX_PEAK_BYTES = 64 * 1024 * 1024

export const OUTER_SHELL_TOO_COMPLEX_MESSAGE =
  'This model is too complex for Ignore internal cavities right now.'

export const OUTER_SHELL_TOO_COMPLEX_GUIDANCE =
  'Try Exact model mode or use a simplified STL.'

/**
 * Cheap metrics available immediately after STL parse / geometry load.
 *
 * @param {import('three').BufferGeometry} geometry
 * @param {{ fileSizeBytes?: number | null }} [options]
 */
export function extractOuterShellComplexityMetrics(
  geometry,
  { fileSizeBytes = null } = {},
) {
  if (!geometry) {
    return {
      triangleCount: 0,
      vertexCount: 0,
      fileSizeBytes: fileSizeBytes ?? null,
      bboxDimensionsMm: { x: 0, y: 0, z: 0 },
    }
  }

  geometry.computeBoundingBox()
  const position = geometry.attributes.position
  const index = geometry.getIndex()
  const vertexCount = position?.count ?? 0
  const triangleCount = index
    ? index.count / 3
    : Math.floor(vertexCount / 3)

  const size = new THREE.Vector3()
  geometry.boundingBox?.getSize(size)

  return {
    triangleCount,
    vertexCount,
    fileSizeBytes: fileSizeBytes ?? null,
    bboxDimensionsMm: {
      x: size.x,
      y: size.y,
      z: size.z,
    },
  }
}

/**
 * Estimate outer-shell memory footprint and algorithmic work before preprocessing.
 *
 * @param {ReturnType<typeof extractOuterShellComplexityMetrics>} metrics
 * @param {number} [resolution]
 */
export function estimateOuterShellMemoryBudget(
  metrics,
  resolution = OUTER_SHELL_MIN_RESOLUTION,
) {
  const { bboxDimensionsMm, triangleCount, vertexCount } = metrics
  const maxDim = Math.max(
    bboxDimensionsMm.x,
    bboxDimensionsMm.y,
    bboxDimensionsMm.z,
    1,
  )
  const cellSize = maxDim / resolution
  const padding = cellSize * 2
  const nx = Math.max(
    4,
    Math.ceil((bboxDimensionsMm.x + padding * 2) / cellSize),
  )
  const ny = Math.max(
    4,
    Math.ceil((bboxDimensionsMm.y + padding * 2) / cellSize),
  )
  const nz = Math.max(
    4,
    Math.ceil((bboxDimensionsMm.z + padding * 2) / cellSize),
  )
  const voxelCount = nx * ny * nz

  // Up to four Uint8Array grids (surface, exterior, solid, dilation scratch).
  const gridBytes = voxelCount * 4
  const rawMeshBytes = vertexCount * 12 + triangleCount * 12
  // prepareCutterMeshFromGeometry clones/welds source + shell geometry.
  const sourcePrepBytes = vertexCount * 12 * 2
  // Marching-cubes extraction produces triangle soup proportional to surface area.
  const surfaceVoxelEstimate = Math.ceil(Math.pow(voxelCount, 2 / 3) * 12)
  const vertexMapEstimateBytes = surfaceVoxelEstimate * 32

  const avgVoxelsPerTriangle = Math.min(
    512,
    Math.max(8, Math.ceil(Math.cbrt(voxelCount))),
  )
  const estimatedRasterizationOps = triangleCount * avgVoxelsPerTriangle

  const peakApproximateBytes =
    gridBytes +
    rawMeshBytes +
    sourcePrepBytes +
    vertexMapEstimateBytes

  return {
    voxelResolution: resolution,
    voxelCount,
    gridDimensions: { nx, ny, nz },
    gridBytes,
    rawMeshBytes,
    sourcePrepBytes,
    vertexMapEstimateBytes,
    peakApproximateBytes,
    estimatedRasterizationOps,
    avgVoxelsPerTriangle,
    largestArrays: [
      { name: 'voxelGrids', bytes: gridBytes },
      { name: 'meshExtractionVertexMap', bytes: vertexMapEstimateBytes },
      { name: 'sourcePrepCopies', bytes: sourcePrepBytes },
      { name: 'rawGeometryTransfer', bytes: rawMeshBytes },
    ].sort((a, b) => b.bytes - a.bytes),
  }
}

/**
 * @param {ReturnType<typeof extractOuterShellComplexityMetrics>} metrics
 * @param {{ resolution?: number }} [options]
 */
export function assessOuterShellComplexity(metrics, options = {}) {
  const resolution = options.resolution ?? OUTER_SHELL_MIN_RESOLUTION
  const memory = estimateOuterShellMemoryBudget(metrics, resolution)
  const reasons = []

  if (metrics.triangleCount > OUTER_SHELL_MAX_TRIANGLES) {
    reasons.push(
      `triangleCount ${metrics.triangleCount} exceeds limit ${OUTER_SHELL_MAX_TRIANGLES}`,
    )
  }
  if (metrics.vertexCount > OUTER_SHELL_MAX_VERTICES) {
    reasons.push(
      `vertexCount ${metrics.vertexCount} exceeds limit ${OUTER_SHELL_MAX_VERTICES}`,
    )
  }
  if (
    metrics.fileSizeBytes != null &&
    metrics.fileSizeBytes > OUTER_SHELL_MAX_FILE_BYTES
  ) {
    reasons.push(
      `fileSizeBytes ${metrics.fileSizeBytes} exceeds limit ${OUTER_SHELL_MAX_FILE_BYTES}`,
    )
  }
  if (memory.voxelCount > OUTER_SHELL_MAX_VOXEL_COUNT) {
    reasons.push(
      `voxelCount ${memory.voxelCount} exceeds limit ${OUTER_SHELL_MAX_VOXEL_COUNT}`,
    )
  }
  if (memory.estimatedRasterizationOps > OUTER_SHELL_MAX_RASTERIZATION_OPS) {
    reasons.push(
      `estimatedRasterizationOps ${memory.estimatedRasterizationOps} exceeds limit ${OUTER_SHELL_MAX_RASTERIZATION_OPS}`,
    )
  }
  if (memory.peakApproximateBytes > OUTER_SHELL_MAX_PEAK_BYTES) {
    reasons.push(
      `peakApproximateBytes ${memory.peakApproximateBytes} exceeds limit ${OUTER_SHELL_MAX_PEAK_BYTES}`,
    )
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    metrics,
    memory,
  }
}

export function createOuterShellTooComplexError(assessment) {
  return createCutterPreparationError(
    CutterPreparationErrorCode.OUTER_SHELL_TOO_COMPLEX,
    OUTER_SHELL_TOO_COMPLEX_MESSAGE,
    {
      diagnostics: {
        outerShellComplexity: assessment,
        complexityBlocked: true,
      },
    },
  )
}

/**
 * Throws when outer-shell preprocessing would exceed safe complexity limits.
 *
 * @param {import('three').BufferGeometry} geometry
 * @param {{ fileSizeBytes?: number | null, resolution?: number }} [options]
 */
export function assertOuterShellComplexityAllowed(geometry, options = {}) {
  const metrics = extractOuterShellComplexityMetrics(geometry, {
    fileSizeBytes: options.fileSizeBytes ?? null,
  })
  const assessment = assessOuterShellComplexity(metrics, {
    resolution: options.resolution,
  })
  if (!assessment.allowed) {
    throw createOuterShellTooComplexError(assessment)
  }
  return assessment
}

export function isOuterShellTooComplexError(error) {
  return error?.code === CutterPreparationErrorCode.OUTER_SHELL_TOO_COMPLEX
}
