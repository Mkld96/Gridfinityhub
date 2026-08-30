import Module from 'manifold-3d'
import { buildGridfinityBlankBodyWithDiagnostics } from '../lib/gridfinity/blankBody/buildGridfinityBlankBodyManifold.js'
import { buildSimpleRectangularBlankManifold } from '../lib/gridfinity/blankBody/buildSimpleRectangularBlankManifold.js'
import {
  assertClosedMeshSummary,
  summarizeManifoldMesh,
} from '../lib/gridfinity/blankBody/meshMeshSummary.js'
import { assertManifoldValid } from '../lib/gridfinity/blankBody/manifoldBox.js'
import { buildBlankBodyCacheKey } from '../lib/booleanCutout/blankBodyCacheKey.js'
import {
  inspectBooleanSubtraction,
  inspectBlankOnlySubtraction,
  serializeSubtractionInspection,
} from '../lib/booleanCutout/booleanSubtractionInspection.js'
import {
  extractStackTop,
  logBooleanWorkerStage,
  logBooleanWorkerResponseOutgoing,
} from '../lib/booleanCutout/booleanJobDiagnostics.js'
import {
  applyPlacementToCutterMesh,
  resolveOuterShellCutterFromRaw,
} from '../lib/booleanCutout/resolveOuterShellCutter.js'
import { logOuterShellCutterBoundsBeforeManifold } from '../lib/booleanCutout/outerShellCutter.js'
import {
  computeBlankBoundsFromBlock,
  serializeBoundsPlain,
} from '../lib/booleanCutout/cutoutOverlapSummary.js'

self.postMessage({
  type: 'gridfinity-blank-worker-ready',
})

function postGridfinityBlankWorkerInternalError(error) {
  self.postMessage({
    type: 'gridfinity-blank-worker-internal-error',
    error: {
      name: error?.name ?? 'Error',
      message: error?.message ?? String(error),
      stack: error?.stack ?? null,
    },
  })
}

function logWorkerGlobalError(label, event) {
  const error = event?.reason ?? event?.error ?? null
  console.error(`[boolean-cutout-worker-${label}]`, {
    message: event?.message ?? null,
    filename: event?.filename ?? null,
    lineno: typeof event?.lineno === 'number' ? event.lineno : null,
    colno: typeof event?.colno === 'number' ? event.colno : null,
    errorName: error?.name ?? null,
    errorMessage: error?.message ?? null,
    stackTop: error ? extractStackTop(error) : null,
  })
}

self.addEventListener('error', (event) => {
  logWorkerGlobalError('error', event)
})

self.addEventListener('unhandledrejection', (event) => {
  logWorkerGlobalError('unhandledrejection', event)
})

const PERF_VERBOSE =
  import.meta.env.DEV === true &&
  import.meta.env.VITE_GRIDFINITY_PERF_VERBOSE === '1'

let wasmPromise = null

/** @type {Map<string, { numProp: number, vertProperties: Float32Array, triVerts: Uint32Array }>} */
const blankMeshCache = new Map()

/** @type {Map<string, { numProp: number, vertProperties: Float32Array, triVerts: Uint32Array, diagnostics?: object }>} */
const outerShellNormalizedCache = new Map()

/** @type {number | null} */
let activeJobId = null

function perfVerboseLog(label, payload) {
  if (PERF_VERBOSE) {
    console.info(label, payload)
  }
}

function nowMs() {
  return performance.now()
}

async function getManifoldWasm() {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      self.postMessage({ type: 'gridfinity-blank-worker-wasm-start' })
      const t0 = nowMs()
      const wasm = await Module()
      wasm.setup()
      self.postMessage({ type: 'gridfinity-blank-worker-wasm-ready' })
      return { wasm, initMs: nowMs() - t0 }
    })()
  }
  const result = await wasmPromise
  return result.wasm
}

function copyMesh(mesh) {
  return {
    numProp: mesh.numProp,
    vertProperties: new Float32Array(mesh.vertProperties),
    triVerts: new Uint32Array(mesh.triVerts),
  }
}

function createCutterManifold(wasm, cutter, timings, blankBlock = null) {
  const { Manifold, Mesh } = wasm
  const t0 = nowMs()

  if (cutter.diagnostics?.ignoreInternalCavities) {
    const blankBounds = blankBlock
      ? serializeBoundsPlain(computeBlankBoundsFromBlock(blankBlock))
      : null
    logOuterShellCutterBoundsBeforeManifold(cutter, blankBounds)
  }

  const cutterMesh = new Mesh({
    numProp: cutter.numProp ?? 3,
    triVerts: cutter.triVerts,
    vertProperties: cutter.vertProperties,
  })

  if (typeof cutterMesh.merge === 'function') {
    cutterMesh.merge()
  }

  let status = 'NoError'
  try {
    const cutterManifold = new Manifold(cutterMesh)
    status = cutterManifold.status?.() ?? 'NoError'
    timings.cutterManifoldMs = (timings.cutterManifoldMs ?? 0) + (nowMs() - t0)
    if (status !== 'NoError') {
      cutterManifold.delete?.()
      const error = new wasm.ManifoldError(status)
      error.diagnostics = {
        ...cutter.diagnostics,
        manifoldStatus: status,
        manifoldErrorCode: status,
      }
      throw error
    }
    return cutterManifold
  } catch (error) {
    timings.cutterManifoldMs = (timings.cutterManifoldMs ?? 0) + (nowMs() - t0)
    if (!error.diagnostics) {
      error.diagnostics = {
        ...cutter.diagnostics,
        manifoldStatus: status,
        manifoldErrorCode: error.code ?? error.name ?? status,
      }
    }
    throw error
  }
}

function resolveDeferredOuterShellCutter(cutter, timings, jobId, trace = null) {
  const cacheKey = cutter.normalizedCacheKey
  if (cacheKey && outerShellNormalizedCache.has(cacheKey)) {
    timings.outerShellCacheHit = true
    const cached = outerShellNormalizedCache.get(cacheKey)
    return {
      numProp: cached.numProp,
      vertProperties: cached.vertProperties,
      triVerts: cached.triVerts,
      diagnostics: cached.diagnostics ?? null,
      objectName: cutter.objectName ?? null,
    }
  }

  timings.outerShellCacheHit = false
  if (activeJobId != null && activeJobId !== jobId) {
    return { cancelled: true }
  }

  emitWorkerStage(trace, 'outer-shell-start')
  const stageTimings = {}
  const outerShellT0 = nowMs()
  let prepared
  try {
    prepared = resolveOuterShellCutterFromRaw(cutter, stageTimings)
  } catch (error) {
    emitWorkerStage(trace, 'outer-shell-complete', {
      success: false,
      error,
    })
    if (!error.objectName && cutter.objectName) {
      error.objectName = cutter.objectName
    }
    throw error
  }
  timings.outerShellPrepMs = nowMs() - outerShellT0
  timings.outerShellStageTimings = stageTimings
  emitWorkerStage(trace, 'outer-shell-complete')

  if (activeJobId != null && activeJobId !== jobId) {
    return { cancelled: true }
  }

  const normalized = {
    numProp: prepared.numProp,
    vertProperties: prepared.vertProperties,
    triVerts: prepared.triVerts,
    diagnostics: prepared.diagnostics ?? null,
    objectName: cutter.objectName ?? null,
  }

  if (cacheKey) {
    outerShellNormalizedCache.set(cacheKey, {
      ...copyMesh(normalized),
      diagnostics: normalized.diagnostics,
    })
  }

  return normalized
}

function prepareCutterInput(cutter, timings, jobId, trace = null) {
  if (!cutter.deferOuterShell) {
    return cutter
  }

  const unplaced = {
    vertProperties: cutter.vertProperties,
    triVerts: cutter.triVerts,
    flipWinding: cutter.flipWinding ?? false,
    normalizedCacheKey: cutter.normalizedCacheKey ?? null,
    objectName: cutter.objectName ?? null,
    fileSizeBytes: cutter.fileSizeBytes ?? null,
  }

  const resolved = resolveDeferredOuterShellCutter(unplaced, timings, jobId, trace)
  if (resolved?.cancelled) {
    return { cancelled: true }
  }

  if (cutter.placement) {
    return applyPlacementToCutterMesh(resolved, cutter.placement)
  }

  return resolved
}

function createBlockManifold(wasm, block) {
  if (block?.type !== 'gridfinity') {
    throw new Error('Boolean cutout requires a Gridfinity blank body definition.')
  }

  if (block.blankGenerator === 'simple') {
    const manifold = buildSimpleRectangularBlankManifold(wasm, block)
    assertManifoldValid(wasm, manifold, 'Simple rectangular blank')
    const summary = summarizeManifoldMesh(manifold.getMesh())
    assertClosedMeshSummary(summary, 'Simple rectangular blank')
    return {
      manifold,
      diagnostics: {
        blankGenerator: 'simple',
        baseCellCount: 0,
        manifoldSolidsBeforeBaseUnion: 1,
        manifoldSolidsBeforeFinalUnion: 1,
        trianglesAfterFinalUnion: summary.triangleCount,
        finalBoundaryEdges: summary.boundaryEdgeCount,
        finalNonManifoldEdges: summary.nonManifoldEdgeCount,
        finalDuplicateTriangles: summary.duplicateTriangleCount,
        renderedResultMeshes: 1,
      },
    }
  }

  return buildGridfinityBlankBodyWithDiagnostics(wasm, block)
}

function getOrBuildBlankManifold(wasm, block, timings) {
  const cacheKey = buildBlankBodyCacheKey(block)
  const cachedMesh = cacheKey ? blankMeshCache.get(cacheKey) : null

  if (cachedMesh) {
    timings.blankBuildMs = 0
    timings.blankCacheHit = true
    const { Manifold, Mesh } = wasm
    const t0 = nowMs()
    const mesh = new Mesh({
      numProp: cachedMesh.numProp,
      triVerts: cachedMesh.triVerts,
      vertProperties: cachedMesh.vertProperties,
    })
    const manifold = new Manifold(mesh)
    timings.blankManifoldFromCacheMs = nowMs() - t0
    return {
      manifold,
      diagnostics: { blankCacheHit: true },
    }
  }

  const t0 = nowMs()
  const blankBuild = createBlockManifold(wasm, block)
  timings.blankBuildMs = nowMs() - t0
  timings.blankCacheHit = false

  if (cacheKey) {
    blankMeshCache.set(cacheKey, copyMesh(blankBuild.manifold.getMesh()))
  }

  return blankBuild
}

function createCombinedCutterManifold(
  wasm,
  cutters,
  timings,
  { blockManifold = null, blankBlock = null, skipNonIntersecting = false, jobId = null, trace = null } = {},
) {
  if (!cutters?.length) {
    throw new Error('No cutter meshes provided.')
  }

  let combined = null
  const nonIntersecting = []

  for (let index = 0; index < cutters.length; index += 1) {
    const cutter = cutters[index]
    let cutterManifold = null
    try {
      const preparedCutter = prepareCutterInput(
        cutter,
        timings,
        jobId ?? activeJobId,
        trace,
      )
      if (preparedCutter?.cancelled) {
        return { cancelled: true }
      }

      cutterManifold = createCutterManifold(wasm, preparedCutter, timings, blankBlock)
      if (cutterManifold.isEmpty()) {
        throw new Error(
          `Cutter mesh is empty after Manifold import (${cutter.objectName ?? `object ${index + 1}`}).`,
        )
      }

      if (skipNonIntersecting && blockManifold) {
        const intersection = blockManifold.intersect(cutterManifold)
        const intersectsBlank = !intersection.isEmpty()
        intersection.delete?.()
        if (!intersectsBlank) {
          nonIntersecting.push(cutter.objectName ?? `object ${index + 1}`)
          cutterManifold.delete?.()
          cutterManifold = null
          continue
        }
      }

      if (!combined) {
        combined = cutterManifold
        cutterManifold = null
        continue
      }

      const union = combined.add(cutterManifold)
      combined.delete?.()
      cutterManifold.delete?.()
      combined = union
    } catch (error) {
      cutterManifold?.delete?.()
      combined?.delete?.()
      if (!error.objectName && cutter.objectName) {
        error.objectName = cutter.objectName
      }
      if (cutter.objectName && !String(error.message).includes(cutter.objectName)) {
        error.message = `Cutout failed for ${cutter.objectName}: ${error.message}`
      }
      throw error
    }
  }

  if (!combined) {
    if (skipNonIntersecting) {
      return { combined: null, nonIntersecting }
    }
    throw new Error('No cutter meshes provided.')
  }

  if (skipNonIntersecting) {
    return { combined, nonIntersecting }
  }

  return combined
}

function runBlankOnlyBuild(wasm, { block }, jobId) {
  let blockManifold = null
  const timings = {
    blankBuildMs: 0,
    blankManifoldFromCacheMs: 0,
    blankCacheHit: false,
  }

  try {
    if (activeJobId != null && activeJobId !== jobId) {
      return { cancelled: true }
    }

    const blankBuild = getOrBuildBlankManifold(wasm, block, timings)
    blockManifold = blankBuild.manifold

    perfVerboseLog('[gridfinity blank-only]', blankBuild.diagnostics)

    if (activeJobId != null && activeJobId !== jobId) {
      return { cancelled: true }
    }

    const extractT0 = nowMs()
    const outMesh = blockManifold.getMesh()
    const mesh = copyMesh(outMesh)
    timings.extractMs = nowMs() - extractT0

    return {
      mesh,
      blankDiagnostics: blankBuild.diagnostics,
      timings,
    }
  } finally {
    blockManifold?.delete?.()
  }
}

function emitWorkerStage(trace, stage, { success = true, error = null } = {}) {
  logBooleanWorkerStage({
    requestId: trace?.requestId ?? null,
    stage,
    success,
    errorName: error?.name ?? null,
    errorMessage: error?.message ?? null,
  })
}

function runBooleanCutout(
  wasm,
  { block, cutters, cutter, skipNonIntersectingCutters = false },
  jobId,
  trace = null,
) {
  const cutterList = cutters ?? (cutter ? [cutter] : [])
  let blockManifold = null
  let cutterManifold = null
  let resultManifold = null
  let intersectionManifold = null
  let blankDiagnostics = null
  /** @type {string} */
  let lastCompletedStage = 'job-received'
  const timings = {
    blankBuildMs: 0,
    blankManifoldFromCacheMs: 0,
    blankCacheHit: false,
    cutterManifoldMs: 0,
    cutterUnionMs: 0,
    subtractMs: 0,
    validationMs: 0,
    extractMs: 0,
    cutterCount: cutterList.length,
  }

  try {
    if (activeJobId != null && activeJobId !== jobId) {
      return { cancelled: true, lastCompletedStage }
    }

    emitWorkerStage(trace, 'blank-build-start')
    const blankBuild = getOrBuildBlankManifold(wasm, block, timings)
    blockManifold = blankBuild.manifold
    blankDiagnostics = blankBuild.diagnostics
    lastCompletedStage = 'blank-build-complete'
    emitWorkerStage(trace, 'blank-build-complete')

    perfVerboseLog('[boolean blank]', blankDiagnostics)

    if (activeJobId != null && activeJobId !== jobId) {
      return { cancelled: true, lastCompletedStage }
    }

    emitWorkerStage(trace, 'cutter-build-start')
    const unionT0 = nowMs()
    const unionResult = createCombinedCutterManifold(
      wasm,
      cutterList,
      timings,
      skipNonIntersectingCutters
        ? { blockManifold, blankBlock: block, skipNonIntersecting: true, jobId, trace }
        : { blankBlock: block, jobId, trace },
    )
    timings.cutterUnionMs = nowMs() - unionT0
    lastCompletedStage = 'cutter-build-complete'
    emitWorkerStage(trace, 'cutter-build-complete')

    const nonIntersectingCutters = skipNonIntersectingCutters
      ? unionResult.nonIntersecting
      : []
    cutterManifold = skipNonIntersectingCutters
      ? unionResult.combined
      : unionResult

    if (!cutterManifold) {
      const extractT0 = nowMs()
      const outMesh = blockManifold.getMesh()
      const mesh = copyMesh(outMesh)
      timings.extractMs = nowMs() - extractT0
      lastCompletedStage = 'mesh-extraction-complete'
      emitWorkerStage(trace, 'mesh-extraction-complete')

      return {
        mesh,
        blankDiagnostics: {
          ...blankDiagnostics,
          nonIntersectingCutters,
          renderedResultMeshes: 1,
        },
        subtractionInspection: serializeSubtractionInspection(
          inspectBlankOnlySubtraction(blockManifold),
          trace?.requestId ?? null,
        ),
        timings,
        lastCompletedStage,
      }
    }

    emitWorkerStage(trace, 'intersection-start')
    try {
      intersectionManifold = blockManifold.intersect(cutterManifold)
      lastCompletedStage = 'intersection-complete'
      emitWorkerStage(trace, 'intersection-complete')
    } catch (error) {
      emitWorkerStage(trace, 'intersection-complete', { success: false, error })
      throw error
    } finally {
      intersectionManifold?.delete?.()
      intersectionManifold = null
    }

    emitWorkerStage(trace, 'subtraction-start')
    const subtractT0 = nowMs()
    try {
      resultManifold = blockManifold.subtract(cutterManifold)
      timings.subtractMs = nowMs() - subtractT0
      lastCompletedStage = 'subtraction-complete'
      emitWorkerStage(trace, 'subtraction-complete')
    } catch (error) {
      emitWorkerStage(trace, 'subtraction-complete', { success: false, error })
      throw error
    }

    const subtractionInspection = serializeSubtractionInspection(
      inspectBooleanSubtraction(
        blockManifold,
        cutterManifold,
        resultManifold,
      ),
      trace?.requestId ?? null,
    )

    if (resultManifold.isEmpty()) {
      throw new Error(
        'Boolean result is empty — the cutter may remove the entire blank.',
      )
    }

    const validationT0 = nowMs()
    assertManifoldValid(wasm, resultManifold, 'Boolean cutout result')
    const resultSummary = summarizeManifoldMesh(resultManifold.getMesh())
    timings.validationMs = nowMs() - validationT0

    const extractT0 = nowMs()
    const outMesh = resultManifold.getMesh()
    const mesh = copyMesh(outMesh)
    timings.extractMs = nowMs() - extractT0
    lastCompletedStage = 'mesh-extraction-complete'
    emitWorkerStage(trace, 'mesh-extraction-complete')

    perfVerboseLog('[boolean result]', {
      ...blankDiagnostics,
      resultTriangleCount: resultSummary.triangleCount,
      nonIntersectingCutters,
    })

    return {
      mesh,
      blankDiagnostics: {
        ...blankDiagnostics,
        resultTriangleCount: resultSummary.triangleCount,
        resultBoundaryEdges: resultSummary.boundaryEdgeCount,
        resultNonManifoldEdges: resultSummary.nonManifoldEdgeCount,
        resultDuplicateTriangles: resultSummary.duplicateTriangleCount,
        nonIntersectingCutters,
        renderedResultMeshes: 1,
      },
      subtractionInspection,
      timings,
      lastCompletedStage,
    }
  } catch (error) {
    if (!error.workerStage) {
      error.workerStage = lastCompletedStage
    }
    throw error
  } finally {
    intersectionManifold?.delete?.()
    blockManifold?.delete?.()
    cutterManifold?.delete?.()
    resultManifold?.delete?.()
  }
}

self.onmessage = async (event) => {
  try {
  const {
    id,
    block,
    cutters,
    cutter,
    mode,
    skipNonIntersectingCutters = false,
    trace = null,
  } = event.data ?? {}
  const cutterList = cutters ?? (cutter ? [cutter] : [])
  activeJobId = id
  const jobKind = mode === 'blank-only' ? 'blank-only' : 'cutout'
  const totalT0 = nowMs()
  /** @type {string} */
  let lastCompletedStage = 'job-received'

  if (mode !== 'blank-only') {
    emitWorkerStage(trace, 'job-received')
  }

  try {
    const wasmInitT0 = nowMs()
    const wasm = await getManifoldWasm()
    const wasmInitMs = nowMs() - wasmInitT0

    if (activeJobId !== id) {
      self.postMessage({ id, jobKind, cancelled: true })
      return
    }

    if (mode !== 'blank-only') {
      lastCompletedStage = 'wasm-ready'
      emitWorkerStage(trace, 'wasm-ready')
    }

    const result =
      mode === 'blank-only'
        ? runBlankOnlyBuild(wasm, { block }, id)
        : runBooleanCutout(
            wasm,
            { block, cutters: cutterList, skipNonIntersectingCutters },
            id,
            trace,
          )

    if (result.cancelled) {
      self.postMessage({ id, jobKind, cancelled: true })
      return
    }

    const { mesh, blankDiagnostics, subtractionInspection, timings } = result
    if (result.lastCompletedStage) {
      lastCompletedStage = result.lastCompletedStage
    }
    const workerTimings = {
      wasmInitMs,
      ...timings,
      totalWorkerMs: nowMs() - totalT0,
    }

    if (mode !== 'blank-only') {
      lastCompletedStage = 'response-posted'
      emitWorkerStage(trace, 'response-posted')
    }

    const response = {
      id,
      jobKind,
      ok: true,
      mesh,
      blankDiagnostics,
      subtractionInspection,
      workerTimings,
    }

    logBooleanWorkerResponseOutgoing({
      requestId: trace?.requestId ?? null,
      jobKind,
      hasSubtractionInspection: Boolean(subtractionInspection),
      subtractionInspectionKeys: subtractionInspection
        ? Object.keys(subtractionInspection)
        : [],
      responseKeys: Object.keys(response),
    })

    self.postMessage(response, [mesh.vertProperties.buffer, mesh.triVerts.buffer])
  } catch (error) {
    postGridfinityBlankWorkerInternalError(error)

    if (mode !== 'blank-only') {
      self.postMessage({
        type: 'prod-cutout-failed',
        requestId: trace?.requestId ?? null,
        stage: error.workerStage ?? lastCompletedStage,
        errorName: error?.name ?? 'Error',
        errorMessage: error?.message ?? String(error),
      })
    }

    if (activeJobId !== id) {
      self.postMessage({ id, jobKind, cancelled: true })
      return
    }

    self.postMessage({
      id,
      jobKind,
      ok: false,
      failure: {
        message: error.message,
        code: error.code ?? error.name,
        stage: error.workerStage ?? lastCompletedStage,
        diagnostics: error.diagnostics ?? cutterList[0]?.diagnostics,
        repairReport:
          error.repairReport ?? cutterList[0]?.diagnostics?.repairReport ?? null,
        objectName: error.objectName ?? null,
      },
    })
  } finally {
    if (activeJobId === id) {
      activeJobId = null
    }
  }
  } catch (error) {
    postGridfinityBlankWorkerInternalError(error)
    throw error
  }
}
