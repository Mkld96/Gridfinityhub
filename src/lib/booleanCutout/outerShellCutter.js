import { buildVoxelExteriorSolidGeometry } from './voxelClosedProxy.js'
import { prepareCutterMeshFromGeometry } from './prepareCutterMeshForManifold.js'
import {
  analyzeVoxelShellTopology,
  logOuterShellTopologyInvalid,
} from './voxelMeshTopology.js'
import {
  computeTriangleMeshBounds,
  serializeBoundsPlain,
} from './cutoutOverlapSummary.js'
import { computeMeshSignedVolumeMm3 } from '../gridfinity/blankBody/meshMeshSummary.js'
import {
  OUTER_SHELL_MIN_RESOLUTION,
  OUTER_SHELL_TARGET_CELL_SIZE_MM,
  computeOuterShellCellSizeMm,
  resolveOuterShellResolution,
  resolveOuterShellResolutionDetails,
} from './outerShellResolution.js'
import {
  CutterPreparationErrorCode,
  createCutterPreparationError,
} from './cutterPreparationErrors.js'

/** @deprecated use OUTER_SHELL_MIN_RESOLUTION — kept for tests and complexity defaults */
export const OUTER_SHELL_CUTTER_RESOLUTION = OUTER_SHELL_MIN_RESOLUTION

/** Conservative surface marking — half a cell, reduces outward bias vs 0.75. */
export const OUTER_SHELL_SURFACE_THRESHOLD = 0.5

export {
  resolveOuterShellResolution,
  resolveOuterShellResolutionDetails,
  OUTER_SHELL_TARGET_CELL_SIZE_MM,
  OUTER_SHELL_MIN_RESOLUTION,
}

/**
 * Quality diagnostics for outer-shell extraction tuning.
 */
export function logOuterShellQualityDiagnostics(payload) {
  console.info('[outer-shell-quality-diagnostics]', payload)
}

export function buildOuterShellQualityDiagnostics({
  sourceGeometry,
  resolution,
  resolutionDetails,
  stageTimings,
  extractedTriangleCount,
  finalTriangleCount,
  smoothingMethod = 'none',
  smoothingIterations = 0,
}) {
  sourceGeometry.computeBoundingBox()
  const box = sourceGeometry.boundingBox
  const sourceBounds = box
    ? serializeBoundsPlain({
        min: { x: box.min.x, y: box.min.y, z: box.min.z },
        max: { x: box.max.x, y: box.max.y, z: box.max.z },
      })
    : null

  const maxDim =
    resolutionDetails?.maxDimensionMm ??
    Math.max(
      box?.max.x - box?.min.x ?? 0,
      box?.max.y - box?.min.y ?? 0,
      box?.max.z - box?.min.z ?? 0,
      1,
    )

  return {
    sourceBounds,
    maxDimensionMm: maxDim,
    idealResolution: resolutionDetails?.idealResolution ?? null,
    chosenResolution: resolution,
    targetCellSizeMm: OUTER_SHELL_TARGET_CELL_SIZE_MM,
    voxelCellSizeMm: computeOuterShellCellSizeMm(sourceGeometry, resolution),
    clampedByBudget: resolutionDetails?.clampedByBudget ?? false,
    threshold: OUTER_SHELL_SURFACE_THRESHOLD,
    dilationPolicy: 'selective',
    smoothingMethod:
      stageTimings?.sdfSmoothingMethod ?? smoothingMethod,
    smoothingIterations:
      stageTimings?.sdfSmoothingIterations ?? smoothingIterations,
    extractedTriangleCount,
    finalTriangleCount,
    voxelCount: stageTimings?.voxelCount ?? null,
  }
}

/**
 * Lightweight topology gate for voxel shell meshes before Manifold import.
 * @param {import('three').BufferGeometry} shellGeometry
 */
export function assertOuterShellVoxelTopologyValid(shellGeometry) {
  const topology = analyzeVoxelShellTopology(shellGeometry)
  if (topology.isValidManifoldShell) {
    return topology
  }

  logOuterShellTopologyInvalid(topology)
  throw createCutterPreparationError(
    CutterPreparationErrorCode.OUTER_SHELL_NOT_MANIFOLD,
    'Outer-shell voxel mesh is not a valid closed manifold.',
    {
      diagnostics: {
        outerShellTopology: topology,
        boundaryEdgeCount: topology.boundaryEdgeCount,
        nonManifoldEdgeCount: topology.nonManifoldEdgeCount,
        duplicateTriangleCount: topology.duplicateTriangleCount,
        degenerateTriangleCount: topology.degenerateTriangleCount,
      },
    },
  )
}

/**
 * Pre-Manifold bounds/orientation diagnostics for outer-shell cutters.
 * @param {{ vertProperties: Float32Array, triVerts: Uint32Array, diagnostics?: object }} cutter
 * @param {object | null} [blankBounds]
 */
export function logOuterShellCutterBoundsBeforeManifold(cutter, blankBounds = null) {
  const cutterBounds = serializeBoundsPlain(
    computeTriangleMeshBounds({
      vertProperties: cutter.vertProperties,
      triVerts: cutter.triVerts,
    }),
  )
  const signedVolumeMm3 = computeMeshSignedVolumeMm3({
    vertProperties: cutter.vertProperties,
    triVerts: cutter.triVerts,
  })
  const boundsOverlap =
    blankBounds && cutterBounds
      ? !(
          cutterBounds.max.x < blankBounds.min.x ||
          cutterBounds.min.x > blankBounds.max.x ||
          cutterBounds.max.y < blankBounds.min.y ||
          cutterBounds.min.y > blankBounds.max.y ||
          cutterBounds.max.z < blankBounds.min.z ||
          cutterBounds.min.z > blankBounds.max.z
        )
      : null

  console.info('[outer-shell-cutter-before-manifold]', {
    cutterBounds,
    blankBounds: blankBounds ?? null,
    boundsOverlap,
    signedVolumeMm3,
    triangleCount: cutter.triVerts.length / 3,
    ignoreInternalCavities: cutter.diagnostics?.ignoreInternalCavities ?? true,
    solidOrientationFlipped:
      cutter.diagnostics?.outerShellSolidOrientationFlipped ?? null,
  })

  return { cutterBounds, boundsOverlap, signedVolumeMm3 }
}

/**
 * Derive a watertight exterior solid from baked cutter geometry.
 * Fills enclosed internal cavities; preserves concave exterior detail.
 */
export function buildOuterShellCutterGeometry(
  bakedGeometry,
  {
    resolution = null,
    flipWinding = false,
    stageTimings = null,
    smoothSdf = false,
  } = {},
) {
  const startedAt = performance.now()
  const resolutionDetails = resolveOuterShellResolutionDetails(bakedGeometry)
  const chosenResolution = resolution ?? resolutionDetails.chosenResolution

  // Reuse exact cutter validity rules so voxel fill cannot bypass unsafe open meshes.
  if (!stageTimings) {
    prepareCutterMeshFromGeometry(bakedGeometry, { flipWinding })
  }

  let shellGeometry = null
  let extractedTriangleCount = 0
  try {
    shellGeometry = buildVoxelExteriorSolidGeometry(bakedGeometry, {
      resolution: chosenResolution,
      allowConvexFallback: false,
      surfaceThresholdFactor: OUTER_SHELL_SURFACE_THRESHOLD,
      dilationPolicy: 'selective',
      smoothSdf,
      stageTimings,
    })
    extractedTriangleCount = shellGeometry.getIndex()
      ? shellGeometry.getIndex().count / 3
      : Math.floor(shellGeometry.attributes.position.count / 3)
  } catch (error) {
    if (error?.code === 'OUTER_SHELL_SOLIDIFICATION_FAILED') {
      throw createCutterPreparationError(
        CutterPreparationErrorCode.INVALID_TRIANGLES,
        'Could not derive an outer-shell solid from this mesh.',
        {
          diagnostics: {
            outerShellMs: performance.now() - startedAt,
            outerShellResolution: chosenResolution,
          },
        },
      )
    }
    throw error
  }

  const shellTopology = assertOuterShellVoxelTopologyValid(shellGeometry)
  const solidOrientation = shellGeometry.userData.solidOrientation ?? null
  const finalTriangleCount = shellGeometry.getIndex()
    ? shellGeometry.getIndex().count / 3
    : Math.floor(shellGeometry.attributes.position.count / 3)

  const qualityDiagnostics = buildOuterShellQualityDiagnostics({
    sourceGeometry: bakedGeometry,
    resolution: chosenResolution,
    resolutionDetails,
    stageTimings,
    extractedTriangleCount,
    finalTriangleCount,
  })
  logOuterShellQualityDiagnostics(qualityDiagnostics)

  return {
    geometry: shellGeometry,
    diagnostics: {
      outerShellMs: performance.now() - startedAt,
      outerShellResolution: chosenResolution,
      outerShellTriangleCount: finalTriangleCount,
      outerShellTopology: shellTopology,
      outerShellSolidOrientationFlipped:
        solidOrientation?.flippedTriangleWinding ?? false,
      outerShellSignedVolumeMm3: solidOrientation?.signedVolumeMm3 ?? null,
      outerShellQuality: qualityDiagnostics,
      voxelStageTimings: stageTimings ?? null,
    },
  }
}
