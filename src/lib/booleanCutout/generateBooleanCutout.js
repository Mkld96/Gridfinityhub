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
 * Run block − cutter(s) boolean in a Web Worker.
 * Accepts `cutters` array or legacy single `cutter`.
 */
export function generateBooleanCutout({ block, cutter, cutters }) {
  const cutterList = cutters ?? (cutter ? [cutter] : [])
  if (cutterList.length === 0) {
    return Promise.reject(new Error('No cutter meshes to subtract.'))
  }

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
      err.objectName = failure.objectName
      reject(err)
    }

    const onError = (event) => {
      cleanup()
      reject(new Error(event.message ?? 'Boolean cutout worker failed.'))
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
      },
      transferables,
    )
  })
}

export function terminateBooleanCutoutWorker() {
  worker?.terminate()
  worker = null
  activeJob = null
}
