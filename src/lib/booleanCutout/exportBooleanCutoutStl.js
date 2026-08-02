import * as THREE from 'three'
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js'
import { buildExportFilename } from './buildExportFilename.js'
import {
  formatExportValidationUserMessage,
  logExportValidationDiagnostics,
} from './formatExportValidationUserMessage.js'
import { prepareBooleanCutoutExportGeometry } from './prepareBooleanCutoutExportGeometry.js'
import { validateBooleanCutoutForExport } from './validateBooleanCutoutExport.js'

/**
 * Export authoritative indexed boolean cutout (clone + print alignment + binary STL).
 */
export function exportBooleanCutoutStl({
  authoritativeGeometry,
  sourceFileName,
  gridX,
  gridY,
  multiObject = false,
}) {
  const validation = validateBooleanCutoutForExport(authoritativeGeometry)
  if (!validation.ok) {
    logExportValidationDiagnostics(validation, 'boolean cutout export')
    const error = new Error(formatExportValidationUserMessage(validation))
    error.validation = validation
    throw error
  }

  const exportGeometry = prepareBooleanCutoutExportGeometry(authoritativeGeometry)

  try {
    const mesh = new THREE.Mesh(exportGeometry)
    const exporter = new STLExporter()
    const buffer = exporter.parse(mesh, { binary: true })
    const filename = buildExportFilename(sourceFileName, gridX, gridY, {
      multiObject,
    })

    downloadBinaryStl(buffer, filename)

    return {
      filename,
      triangleCount: validation.triangleCount,
      outputByteLength: buffer.byteLength,
    }
  } finally {
    exportGeometry.dispose()
  }
}

function downloadBinaryStl(buffer, filename) {
  const blob = new Blob([buffer], { type: 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}
