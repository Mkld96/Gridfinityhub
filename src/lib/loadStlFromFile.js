import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { prepareLoadedGeometry } from './prepareLoadedGeometry.js'
import {
  beginInitialUploadTimeline,
  createUploadOperationId,
  logInitialUploadTimelineEvent,
} from './booleanCutout/initialUploadTimelineDiagnostics.js'
import {
  beginUploadPerfSession,
  logMeshCounts,
  perfMark,
  perfMeasure,
} from './performance/uploadCutoutPerf.js'

export function loadStlFromFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file selected'))
      return
    }

    const extension = file.name.split('.').pop()?.toLowerCase()
    if (extension !== 'stl') {
      reject(new Error('Please choose an .stl file'))
      return
    }

    const uploadOperationId = createUploadOperationId()
    beginInitialUploadTimeline({ uploadOperationId, fileName: file.name })
    beginUploadPerfSession(file.name, uploadOperationId)
    perfMark('upload.file.selected')

    const reader = new FileReader()

    reader.onerror = () => {
      reject(reader.error ?? new Error('Could not read file'))
    }

    reader.onload = () => {
      const objectUrl = URL.createObjectURL(file)
      try {
        perfMark('upload.parse.start')
        const loader = new STLLoader()
        const geometry = loader.parse(reader.result)
        prepareLoadedGeometry(geometry)
        perfMark('upload.parse.end')
        perfMeasure('upload.parse', 'upload.parse.start', 'upload.parse.end')

        const position = geometry.getAttribute('position')
        logMeshCounts({
          uploadedTriangles: position ? position.count / 3 : 0,
          finalTriangles: null,
        })

        logInitialUploadTimelineEvent({
          event: 'parse-complete',
          fileName: file.name,
          geometryReady: Boolean(geometry),
        })

        resolve({
          geometry,
          objectUrl,
          fileName: file.name,
          sourceArrayBuffer: reader.result,
          uploadOperationId,
        })
      } catch (error) {
        URL.revokeObjectURL(objectUrl)
        reject(error instanceof Error ? error : new Error('Invalid STL file'))
      }
    }

    reader.readAsArrayBuffer(file)
  })
}
