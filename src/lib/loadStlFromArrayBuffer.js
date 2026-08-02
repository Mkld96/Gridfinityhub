import * as THREE from 'three'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js'
import { prepareLoadedGeometry } from './prepareLoadedGeometry.js'

/**
 * Parse STL bytes through the same path as file upload.
 */
export function loadStlFromArrayBuffer(arrayBuffer, fileName = 'model.stl') {
  if (!arrayBuffer || arrayBuffer.byteLength === 0) {
    throw new Error('STL data is empty.')
  }

  const loader = new STLLoader()
  const geometry = loader.parse(arrayBuffer)
  prepareLoadedGeometry(geometry)

  const blob = new Blob([arrayBuffer], { type: 'application/octet-stream' })
  const objectUrl = URL.createObjectURL(blob)

  return {
    geometry,
    objectUrl,
    fileName,
    sourceArrayBuffer: arrayBuffer,
  }
}

export function exportGeometryToStlArrayBuffer(geometry) {
  if (!geometry) {
    throw new Error('No geometry to export.')
  }

  const mesh = new THREE.Mesh(geometry)
  const exporter = new STLExporter()
  return exporter.parse(mesh, { binary: true })
}
