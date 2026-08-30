import { createBooleanCutoutGeometryFromManifold } from './manifoldToThreeGeometry.js'
import gridfinityBlankWorkerUrl from '../../workers/booleanCutout.worker.js?worker&url'
import {
  formatWorkerErrorEvent,
  logBooleanJobFailed,
  logBooleanWorkerResponseIncoming,
  logGridfinityBlankWorkerError,
} from './booleanJobDiagnostics.js'
import { logProdCutoutFailed } from './prodCutoutDiagnostics.js'
import {
  isPerfVerbose,
  perfMark,
  perfMeasure,
  perfVerboseLog,
  recordWorkerTimings,
} from '../performance/uploadCutoutPerf.js'

let worker = null
/** Shared counter so blank-only and cutout jobs never reuse the same worker id. */
let workerJobId = 0

/** @typedef {'blank-only' | 'cutout'} BooleanWorkerJobKind */

/**
 * @param {MessageEvent['data']} eventData
 * @param {number} expectedId
 * @param {BooleanWorkerJobKind} expectedJobKind
 */
export function matchesBooleanWorkerResponse(eventData, expectedId, expectedJobKind) {
  return (
    eventData?.id === expectedId &&
    eventData?.jobKind === expectedJobKind
  )
}

function allocateWorkerJobId() {
  return (workerJobId += 1)
}

/** @type {{ id: number, reject: (error: Error) => void, cleanup: () => void } | null} */
let activeJob = null

/** @type {{ id: number, reject: (error: Error) => void, cleanup: () => void } | null} */
let activeBlankJob = null

export class BooleanCutoutCancelledError extends Error {
  constructor() {
    super('Boolean cutout cancelled')
    this.name = 'BooleanCutoutCancelledError'
    this.cancelled = true
  }
}

export class BlankGenerationCancelledError extends Error {
  constructor(reason = 'blank-generation-cancelled') {
    super(reason)
    this.name = 'BlankGenerationCancelledError'
    this.cancelled = true
  }
}

function attachGridfinityBlankWorkerDiagnostics(currentWorker, resolvedWorkerUrl) {
  console.info('[gridfinity-blank-worker-created]', {
    workerUrl: resolvedWorkerUrl,
    workerType: 'module',
  })

  currentWorker.onerror = (event) => {
    console.error('[gridfinity-blank-worker-onerror]', {
      message: event.message,
      filename: event.filename,
      lineno: event.lineno,
      colno: event.colno,
    })
  }

  currentWorker.onmessageerror = (event) => {
    console.error('[gridfinity-blank-worker-messageerror]', {
      data: event.data,
    })
  }

  currentWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'gridfinity-blank-worker-ready') {
      console.info('[gridfinity-blank-worker-ready]')
      return
    }
    if (event.data?.type === 'gridfinity-blank-worker-wasm-start') {
      console.info('[gridfinity-blank-worker-wasm-start]')
      return
    }
    if (event.data?.type === 'gridfinity-blank-worker-wasm-ready') {
      console.info('[gridfinity-blank-worker-wasm-ready]')
      return
    }
    if (event.data?.type === 'gridfinity-blank-worker-internal-error') {
      console.error(
        '[gridfinity-blank-worker-internal-error]',
        event.data.error ?? event.data,
      )
      return
    }
    if (event.data?.type === 'prod-cutout-failed') {
      logProdCutoutFailed({
        requestId: event.data.requestId,
        stage: event.data.stage ?? 'worker-request-handling',
        errorName: event.data.errorName,
        errorMessage: event.data.errorMessage,
      })
      return
    }
  })
}

function getWorker() {
  if (!worker) {
    try {
      console.info('[gridfinity-blank-worker-url]', { url: gridfinityBlankWorkerUrl })
      // Vite only bundles worker entries when new URL(...) is a direct Worker argument.
      worker = new Worker(
        new URL('../../workers/booleanCutout.worker.js', import.meta.url),
        { type: 'module' },
      )
      attachGridfinityBlankWorkerDiagnostics(worker, gridfinityBlankWorkerUrl)
    } catch (error) {
      logBooleanJobFailed({
        requestId: null,
        trigger: 'worker-construction',
        stage: 'worker-construction',
        error,
      })
      throw error
    }
  }
  return worker
}

export function cancelActiveBooleanCutout(reason = 'superseded') {
  if (!activeJob) {
    return false
  }

  const job = activeJob
  activeJob = null
  job.cleanup()
  job.reject(new BooleanCutoutCancelledError(reason))
  // Keep the shared worker alive while a blank-only build is in flight.
  // Superseding a cutout request must not terminate WASM init/blank geometry work.
  if (!activeBlankJob) {
    worker?.terminate()
    worker = null
  }
  return true
}

export function isBooleanCutoutCancelledError(error) {
  return (
    error instanceof BooleanCutoutCancelledError ||
    error?.cancelled === true ||
    error?.name === 'BooleanCutoutCancelledError'
  )
}

export function cancelActiveBlankGeneration(reason = 'superseded') {
  if (!activeBlankJob) {
    return false
  }

  const job = activeBlankJob
  activeBlankJob = null
  job.cleanup()
  job.reject(new BlankGenerationCancelledError(reason))
  return true
}

export function isBlankGenerationCancelledError(error) {
  return (
    error instanceof BlankGenerationCancelledError ||
    error?.cancelled === true ||
    error?.name === 'BlankGenerationCancelledError'
  )
}

/**
 * Build only the Gridfinity blank in the shared worker — no cutters, no subtraction.
 */
export function generateGridfinityBlankOnly({ block }) {
  if (!block) {
    return Promise.reject(new Error('Gridfinity blank block params are required.'))
  }

  cancelActiveBlankGeneration('superseded-by-new-blank-request')

  return new Promise((resolve, reject) => {
    const currentWorker = getWorker()
    const id = allocateWorkerJobId()
    const jobKind = 'blank-only'

    const cleanup = () => {
      currentWorker.removeEventListener('message', onMessage)
      currentWorker.removeEventListener('error', onError)
      if (activeBlankJob?.id === id) {
        activeBlankJob = null
      }
    }

    const onMessage = (event) => {
      if (!matchesBooleanWorkerResponse(event.data, id, jobKind)) {
        return
      }

      logBooleanWorkerResponseIncoming({
        requestId: null,
        workerJobId: id,
        expectedJobKind: jobKind,
        hasSubtractionInspection: Boolean(event.data?.subtractionInspection),
        responseKeys: Object.keys(event.data ?? {}),
      })

      cleanup()

      if (event.data.cancelled) {
        reject(new BlankGenerationCancelledError('worker-cancelled'))
        return
      }

      if (event.data.ok) {
        if (event.data.workerTimings) {
          recordWorkerTimings(event.data.workerTimings)
        }
        perfVerboseLog('[Gridfinity blank-only]', event.data.blankDiagnostics)
        resolve({
          mesh: event.data.mesh,
          blankDiagnostics: event.data.blankDiagnostics ?? null,
        })
        return
      }

      const failure = event.data.failure ?? {}
      reject(
        new Error(failure.message ?? event.data.error ?? 'Gridfinity blank build failed.'),
      )
    }

    const onError = (event) => {
      logGridfinityBlankWorkerError(event)
      cleanup()
      const details = formatWorkerErrorEvent(event)
      const message =
        details.errorMessage ??
        details.message ??
        'Gridfinity blank worker failed.'
      reject(new Error(message))
    }

    activeBlankJob = { id, reject, cleanup }
    currentWorker.addEventListener('message', onMessage)
    currentWorker.addEventListener('error', onError)

    currentWorker.postMessage({
      id,
      mode: 'blank-only',
      block,
    })
  })
}

/**
 * Run block − cutter(s) boolean in a Web Worker.
 * Accepts `cutters` array or legacy single `cutter`.
 */
export function generateBooleanCutout({
  block,
  cutter,
  cutters,
  skipNonIntersectingCutters = false,
  trace = null,
}) {
  const cutterList = cutters ?? (cutter ? [cutter] : [])
  if (cutterList.length === 0) {
    return Promise.reject(new Error('No cutter meshes to subtract.'))
  }

  cancelActiveBooleanCutout('superseded-by-new-request')

  return new Promise((resolve, reject) => {
    const currentWorker = getWorker()
    const id = allocateWorkerJobId()
    const jobKind = 'cutout'

    const cleanup = () => {
      currentWorker.removeEventListener('message', onMessage)
      currentWorker.removeEventListener('error', onError)
      if (activeJob?.id === id) {
        activeJob = null
      }
    }

    const onMessage = (event) => {
      if (!matchesBooleanWorkerResponse(event.data, id, jobKind)) {
        return
      }

      logBooleanWorkerResponseIncoming({
        requestId: trace?.requestId ?? null,
        workerJobId: id,
        expectedJobKind: jobKind,
        hasSubtractionInspection: Boolean(event.data?.subtractionInspection),
        responseKeys: Object.keys(event.data ?? {}),
      })

      cleanup()

      if (event.data.cancelled) {
        reject(new BooleanCutoutCancelledError('worker-cancelled'))
        return
      }

      if (event.data.ok) {
        try {
          perfMark('upload.cutout.geometry.start')
          if (event.data.workerTimings) {
            recordWorkerTimings(event.data.workerTimings)
          }
          perfVerboseLog('[Gridfinity blank diagnostics]', event.data.blankDiagnostics)

          const { authoritativeGeometry, renderGeometry } =
            createBooleanCutoutGeometryFromManifold(event.data.mesh)

          perfMark('upload.cutout.geometry.end')
          perfMeasure(
            'upload.cutout.buffer-geometry',
            'upload.cutout.geometry.start',
            'upload.cutout.geometry.end',
          )

          if (isPerfVerbose()) {
            const index = authoritativeGeometry.getIndex()
            perfVerboseLog('[boolean cutout geometry]', {
              authoritativeIndexed: index != null,
              authoritativeVertices: authoritativeGeometry.getAttribute('position')
                .count,
              authoritativeTriangles: index ? index.count / 3 : 0,
              renderNonIndexedVertices: renderGeometry.getAttribute('position').count,
            })
          }

          resolve({
            authoritativeGeometry,
            renderGeometry,
            blankDiagnostics: event.data.blankDiagnostics ?? null,
            subtractionInspection: event.data.subtractionInspection ?? null,
          })
        } catch (error) {
          logProdCutoutFailed({
            requestId: trace?.requestId ?? null,
            stage: 'geometry-conversion',
            error,
          })
          logBooleanJobFailed({
            requestId: trace?.requestId ?? null,
            trigger: trace?.trigger ?? null,
            stage: 'geometry-conversion',
            error,
            blankCacheKey: trace?.blankCacheKey ?? null,
            objectId: trace?.objectId ?? null,
          })
          reject(error)
        }
        return
      }

      const failure = event.data.failure ?? {}
      const err = new Error(
        failure.message ?? event.data.error ?? 'Boolean cutout failed.',
      )
      err.code = failure.code
      err.diagnostics = failure.diagnostics
      err.repairReport = failure.repairReport
      err.objectName = failure.objectName
      err.workerStage = failure.stage ?? null
      logProdCutoutFailed({
        requestId: trace?.requestId ?? null,
        stage: failure.stage ?? 'worker-response',
        error: err,
      })
      logBooleanJobFailed({
        requestId: trace?.requestId ?? null,
        trigger: trace?.trigger ?? null,
        stage: failure.stage ?? 'worker-response',
        error: err,
        blankCacheKey: trace?.blankCacheKey ?? null,
        objectId: trace?.objectId ?? null,
      })
      reject(err)
    }

    const onError = (event) => {
      cleanup()
      const details = formatWorkerErrorEvent(event)
      const err = new Error(
        details.errorMessage ??
          details.message ??
          'Boolean cutout worker failed.',
      )
      logProdCutoutFailed({
        requestId: trace?.requestId ?? null,
        stage: 'worker-runtime',
        error: err,
      })
      logBooleanJobFailed({
        requestId: trace?.requestId ?? null,
        trigger: trace?.trigger ?? null,
        stage: 'worker-runtime',
        error: err,
        blankCacheKey: trace?.blankCacheKey ?? null,
        objectId: trace?.objectId ?? null,
      })
      reject(err)
    }

    activeJob = { id, reject, cleanup }
    currentWorker.addEventListener('message', onMessage)
    currentWorker.addEventListener('error', onError)

    const cuttersCopy = cutterList.map((item) => ({
      numProp: item.numProp ?? 3,
      vertProperties: item.vertProperties.slice(),
      triVerts: item.triVerts.slice(),
      diagnostics: item.diagnostics ?? null,
      objectName: item.objectName ?? item.diagnostics?.objectName ?? null,
      deferOuterShell: item.deferOuterShell === true,
      flipWinding: item.flipWinding === true,
      normalizedCacheKey: item.normalizedCacheKey ?? null,
      placement: item.placement ?? null,
      fileSizeBytes: item.fileSizeBytes ?? null,
    }))

    const transferables = cuttersCopy.flatMap((item) => [
      item.vertProperties.buffer,
      item.triVerts.buffer,
    ])

    currentWorker.postMessage(
      {
        id,
        block,
        cutters: cuttersCopy,
        skipNonIntersectingCutters,
        trace,
      },
      transferables,
    )
  })
}

export function terminateBooleanCutoutWorker() {
  cancelActiveBlankGeneration('worker-terminated')
  worker?.terminate()
  worker = null
  activeJob = null
  activeBlankJob = null
}

export function getActiveBooleanCutoutJobCount() {
  return activeJob ? 1 : 0
}

export function hasBooleanCutoutWorker() {
  return worker != null
}
