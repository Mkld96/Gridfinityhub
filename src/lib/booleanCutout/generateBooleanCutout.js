import { createBooleanCutoutGeometryFromManifold } from './manifoldToThreeGeometry.js'

let worker = null
let jobId = 0

function getWorker() {
  if (!worker) {
    worker = new Worker(
      new URL('../../workers/booleanCutout.worker.js', import.meta.url),
      { type: 'module' },
    )
  }
  return worker
}

/**
 * Run block − STL boolean in a Web Worker. Returns a new THREE.BufferGeometry on success.
 */
export function generateBooleanCutout({ block, cutter }) {
  return new Promise((resolve, reject) => {
    const currentWorker = getWorker()
    const id = (jobId += 1)

    const onMessage = (event) => {
      if (event.data?.id !== id) {
        return
      }
      currentWorker.removeEventListener('message', onMessage)
      currentWorker.removeEventListener('error', onError)

      if (event.data.ok) {
        try {
          if (event.data.blankDiagnostics) {
            console.info(
              '[Gridfinity blank diagnostics]',
              event.data.blankDiagnostics,
            )
          }
          const { authoritativeGeometry, renderGeometry } =
            createBooleanCutoutGeometryFromManifold(event.data.mesh)

          const index = authoritativeGeometry.getIndex()
          console.info('[boolean cutout geometry]', {
            authoritativeIndexed: index != null,
            authoritativeVertices: authoritativeGeometry.getAttribute('position')
              .count,
            authoritativeTriangles: index ? index.count / 3 : 0,
            renderNonIndexedVertices: renderGeometry.getAttribute('position').count,
          })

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
      currentWorker.removeEventListener('message', onMessage)
      currentWorker.removeEventListener('error', onError)
      reject(new Error(event.message ?? 'Boolean cutout worker failed.'))
    }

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
}
