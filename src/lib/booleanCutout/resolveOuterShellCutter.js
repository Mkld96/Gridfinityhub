import * as THREE from 'three'
import { buildOuterShellCutterGeometry } from './outerShellCutter.js'
import { prepareCutterMeshFromGeometry } from './prepareCutterMeshForManifold.js'
import { assertOuterShellComplexityAllowed } from './outerShellComplexity.js'

/**
 * Reconstruct BufferGeometry from transferable raw mesh buffers.
 */
export function bufferGeometryFromRawMesh(vertProperties, triVerts) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(vertProperties, 3),
  )
  if (triVerts?.length) {
    geometry.setIndex(new THREE.BufferAttribute(triVerts, 1))
  }
  return geometry
}

/**
 * Apply bin placement translation to a prepared or raw cutter mesh copy.
 */
export function applyPlacementToCutterMesh(cutter, placement) {
  const source = cutter.vertProperties
  const vertProperties = new Float32Array(source.length)
  const tx = placement?.x ?? 0
  const ty = placement?.y ?? 0
  const tz = placement?.z ?? 0

  for (let i = 0; i < source.length; i += 3) {
    vertProperties[i] = source[i] + tx
    vertProperties[i + 1] = source[i + 1] + ty
    vertProperties[i + 2] = source[i + 2] + tz
  }

  return {
    numProp: cutter.numProp ?? 3,
    vertProperties,
    triVerts: cutter.triVerts.slice(),
    diagnostics: cutter.diagnostics ?? null,
    objectName: cutter.objectName ?? null,
  }
}

/**
 * Full outer-shell cutter resolution: validity gate → voxel solid → final prep.
 * Intended for worker execution; records per-stage timings when provided.
 *
 * @param {{ vertProperties: Float32Array, triVerts: Uint32Array, flipWinding?: boolean }} cutter
 * @param {Record<string, number>} [stageTimings]
 */
export function resolveOuterShellCutterFromRaw(cutter, stageTimings = null) {
  const timings = stageTimings ?? {}
  const triangleCount = cutter.triVerts.length / 3
  timings.sourceTriangleCount = triangleCount
  timings.thread = typeof self !== 'undefined' && self.constructor?.name === 'DedicatedWorkerGlobalScope'
    ? 'worker'
    : 'main'

  const geometry = bufferGeometryFromRawMesh(cutter.vertProperties, cutter.triVerts)
  assertOuterShellComplexityAllowed(geometry, {
    fileSizeBytes: cutter.fileSizeBytes ?? null,
  })

  const validityT0 = performance.now()
  prepareCutterMeshFromGeometry(geometry, {
    flipWinding: cutter.flipWinding ?? false,
  })
  timings.sourceValidationMs = performance.now() - validityT0

  const outerShellT0 = performance.now()
  let shellGeometry = null
  try {
    const outerShell = buildOuterShellCutterGeometry(geometry, {
      flipWinding: cutter.flipWinding ?? false,
      stageTimings: timings,
    })
    shellGeometry = outerShell.geometry
    timings.outerShellMs = performance.now() - outerShellT0
    Object.assign(timings, outerShell.diagnostics?.voxelStageTimings ?? {})
    timings.voxelResolution = outerShell.diagnostics?.outerShellResolution
  } finally {
    geometry.dispose()
  }

  const finalPrepT0 = performance.now()
  const prepared = prepareCutterMeshFromGeometry(shellGeometry, {
    flipWinding: cutter.flipWinding ?? false,
  })
  shellGeometry.dispose()
  timings.finalCutterPrepMs = performance.now() - finalPrepT0

  prepared.diagnostics = {
    ...prepared.diagnostics,
    ignoreInternalCavities: true,
    deferOuterShell: false,
    outerShellMs: timings.outerShellMs ?? 0,
    outerShellResolution: timings.voxelResolution ?? null,
    outerShellTriangleCount: prepared.triVerts.length / 3,
    outerShellSolidOrientationFlipped:
      timings.outerShellSolidOrientationFlipped ?? false,
    outerShellSignedVolumeMm3: timings.outerShellSignedVolumeMm3 ?? null,
    outerShellStageTimings: { ...timings },
    sourceTriangleCount: triangleCount,
  }

  return prepared
}
