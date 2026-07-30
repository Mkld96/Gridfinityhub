import { createBooleanCutoutGeometryFromManifold } from './manifoldToThreeGeometry.js'
import {
  isPerfVerbose,
  perfMark,
  perfMeasure,
  perfVerboseLog,
  recordWorkerTimings,
} from '../performance/uploadCutoutPerf.js'

let worker = null
let jobId = 0

/** @type {{ id: number, reject: (error: Error) => void, cleanup: () => void } | null} */
let activeJob = null

export class BooleanCutoutCancelledError extends Error {
  constructor() {
    super('Boolean cutout cancelled')
    this.name = 'BooleanCutoutCancelledError'
    this.cancelled = true
  }
}

function getWorker() {
  if (!worker) {
    worker = new Worker(
      new URL('../../workers/booleanCutout.worker.js', import.meta.url),
      { type: 'module' },
    )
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
  terminateBooleanCutoutWorker()
  return true
}

export function isBooleanCutoutCancelledError(error) {
  return (
    error instanceof BooleanCutoutCancelledError ||
    error?.cancelled === true ||
    error?.name === 'BooleanCutoutCancelledError'
  )
}

/**
 * Run block − STL boolean in a Web Worker. Returns a new THREE.BufferGeometry on success.
 * Supersedes and terminates any in-flight worker job.
 */
export function generateBooleanCutout({ block, cutter }) {
  cancelActiveBooleanCutout('superseded-by-new-request')

  return new Promise((resolve, reject) => {
    const currentWorker = getWorker()
    const id = (jobId += 1)

    const cleanup = () => {
      currentWorker.removeEventListener('message', onMessage)
      currentWorker.removeEventListener('error', onError)
      if (activeJob?.id === id) {
        activeJob = null
      }
    }

    const onMessage = (event) => {
      if (event.data?.id !== id) {
        return
      }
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
          })
        } catch (error) {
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
      reject(err)
    }

    const onError = (event) => {
      cleanup()
      reject(new Error(event.message ?? 'Boolean cutout worker failed.'))
    }

    activeJob = { id, reject, cleanup }
    currentWorker.addEventListener('message', onMessage)
    currentWorker.addEventListener('error', onError)

    const cutterCopy = {
      numProp: cutter.numProp ?? 3,
      vertProperties: cutter.vertProperties.slice(),
      triVerts: cutter.triVerts.slice(),
      diagnostics: cutter.diagnostics ?? null,
    }

    currentWorker.postMessage(
      {
        id,
        block,
        cutter: cutterCopy,
      },
      [cutterCopy.vertProperties.buffer, cutterCopy.triVerts.buffer],
    )
  })
}

export function terminateBooleanCutoutWorker() {
  worker?.terminate()
  worker = null
  activeJob = null
}
