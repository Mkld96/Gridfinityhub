import * as THREE from 'three'
import {
  assessOuterShellComplexity,
  extractOuterShellComplexityMetrics,
} from './outerShellComplexity.js'

/** Legacy minimum — adaptive policy never goes below this without a budget clamp. */
export const OUTER_SHELL_MIN_RESOLUTION = 64

/** Upper cap to avoid browser freezes on large models. */
export const OUTER_SHELL_MAX_RESOLUTION = 192

/**
 * Target voxel edge length for outer-shell boolean cutters (mm).
 * resolution ≈ maxDimension / targetCellSizeMm
 */
export const OUTER_SHELL_TARGET_CELL_SIZE_MM = 0.5

/** Resolution step when complexity budget rejects a candidate (legacy; search is now per-unit). */
export const OUTER_SHELL_RESOLUTION_STEP = 1

/**
 * Compute voxel cell size for a given model and resolution choice.
 *
 * @param {import('three').BufferGeometry} geometry
 * @param {number} resolution
 */
export function computeOuterShellCellSizeMm(geometry, resolution) {
  geometry.computeBoundingBox()
  const size = new THREE.Vector3()
  geometry.boundingBox?.getSize(size)
  const maxDim = Math.max(size.x, size.y, size.z, 1)
  return maxDim / resolution
}

/**
 * Adaptive outer-shell resolution from model size and complexity budget.
 *
 * @param {import('three').BufferGeometry} geometry
 * @param {{ fileSizeBytes?: number | null }} [options]
 */
export function resolveOuterShellResolution(geometry, options = {}) {
  const details = resolveOuterShellResolutionDetails(geometry, options)
  return details.chosenResolution
}

/**
 * @param {import('three').BufferGeometry} geometry
 * @param {{ fileSizeBytes?: number | null }} [options]
 */
export function resolveOuterShellResolutionDetails(geometry, options = {}) {
  const metrics = extractOuterShellComplexityMetrics(geometry, {
    fileSizeBytes: options.fileSizeBytes ?? null,
  })
  const maxDim = Math.max(
    metrics.bboxDimensionsMm.x,
    metrics.bboxDimensionsMm.y,
    metrics.bboxDimensionsMm.z,
    1,
  )

  const idealResolution = Math.round(maxDim / OUTER_SHELL_TARGET_CELL_SIZE_MM)
  const resolutionCeiling = Math.min(
    OUTER_SHELL_MAX_RESOLUTION,
    Math.max(OUTER_SHELL_MIN_RESOLUTION, idealResolution),
  )
  let chosenResolution = OUTER_SHELL_MIN_RESOLUTION
  let clampedByBudget = resolutionCeiling !== idealResolution
  let budgetReasons = []

  for (let candidate = resolutionCeiling; candidate >= OUTER_SHELL_MIN_RESOLUTION; candidate -= 1) {
    const assessment = assessOuterShellComplexity(metrics, {
      resolution: candidate,
    })
    budgetReasons = assessment.reasons
    if (assessment.allowed) {
      chosenResolution = candidate
      if (candidate < idealResolution) {
        clampedByBudget = true
      }
      break
    }
    clampedByBudget = true
  }

  const voxelCellSizeMm = maxDim / chosenResolution

  return {
    maxDimensionMm: maxDim,
    idealResolution,
    chosenResolution,
    voxelCellSizeMm,
    targetCellSizeMm: OUTER_SHELL_TARGET_CELL_SIZE_MM,
    clampedByBudget,
    budgetReasons,
  }
}
