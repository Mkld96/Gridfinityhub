import * as THREE from 'three'
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js'
import { buildExportFilename } from './buildExportFilename.js'
import {
  formatExportValidationUserMessage,
  logExportValidationDiagnostics,
} from './formatExportValidationUserMessage.js'
import {
  inspectExportMeshGeometry,
  logExportValidationFailed,
  logExportValidationInspection,
} from './exportGeometryInspection.js'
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
  projectName = null,
}) {
  const validation = validateBooleanCutoutForExport(authoritativeGeometry)
  if (!validation.ok) {
    logExportValidationDiagnostics(validation, 'boolean cutout export')
    validation.exportGeometry?.dispose?.()
    const error = new Error(formatExportValidationUserMessage(validation))
    error.validation = validation
    throw error
  }

  const geometryForExport = validation.exportGeometry ?? authoritativeGeometry
  const exportGeometry = prepareBooleanCutoutExportGeometry(geometryForExport)

  if (validation.exportGeometry && validation.exportGeometry !== authoritativeGeometry) {
    validation.exportGeometry.dispose()
  }

  try {
    const postPrepareInspection = inspectExportMeshGeometry(exportGeometry)
    logExportValidationInspection(postPrepareInspection, 'export-prepared')
    if (!postPrepareInspection.ok) {
      logExportValidationFailed({
        stage: 'export-prepared',
        reasons: postPrepareInspection.reasons,
        inspection: postPrepareInspection,
      })
      throw new Error(
        formatExportValidationUserMessage({
          ok: false,
          reason: postPrepareInspection.reasons[0] ?? 'inspection-failed',
          diagnostics: postPrepareInspection,
        }),
      )
    }

    const mesh = new THREE.Mesh(exportGeometry)
    const exporter = new STLExporter()
    const rawBuffer = exporter.parse(mesh, { binary: true })
    const buffer = normalizeStlBinaryOutput(rawBuffer)
    const filename = buildExportFilename(sourceFileName, gridX, gridY, {
      multiObject,
      projectName,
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

/**
 * Build STL bytes in memory for tests (no download).
 */
export function buildBooleanCutoutStlArrayBuffer({
  authoritativeGeometry,
  sourceFileName = 'model.stl',
  gridX = 1,
  gridY = 1,
  multiObject = false,
  projectName = null,
}) {
  const validation = validateBooleanCutoutForExport(authoritativeGeometry)
  if (!validation.ok) {
    validation.exportGeometry?.dispose?.()
    const error = new Error(formatExportValidationUserMessage(validation))
    error.validation = validation
    throw error
  }

  const geometryForExport = validation.exportGeometry ?? authoritativeGeometry
  const exportGeometry = prepareBooleanCutoutExportGeometry(geometryForExport)

  if (validation.exportGeometry && validation.exportGeometry !== authoritativeGeometry) {
    validation.exportGeometry.dispose()
  }

  try {
    const postPrepareInspection = inspectExportMeshGeometry(exportGeometry)
    if (!postPrepareInspection.ok) {
      throw new Error(
        formatExportValidationUserMessage({
          ok: false,
          reason: postPrepareInspection.reasons[0] ?? 'inspection-failed',
          diagnostics: postPrepareInspection,
        }),
      )
    }

    const mesh = new THREE.Mesh(exportGeometry)
    const exporter = new STLExporter()
    const rawBuffer = exporter.parse(mesh, { binary: true })
    const buffer = normalizeStlBinaryOutput(rawBuffer)
    const filename = buildExportFilename(sourceFileName, gridX, gridY, {
      multiObject,
      projectName,
    })

    return {
      buffer,
      filename,
      triangleCount: validation.triangleCount,
      postPrepareInspection,
    }
  } finally {
    exportGeometry.dispose()
  }
}

function normalizeStlBinaryOutput(data) {
  if (data instanceof ArrayBuffer) {
    return data
  }
  if (ArrayBuffer.isView(data)) {
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  }
  throw new Error('Unexpected STL binary output type.')
}

function downloadBinaryStl(buffer, filename) {
  const arrayBuffer = normalizeStlBinaryOutput(buffer)
  const blob = new Blob([arrayBuffer], { type: 'application/octet-stream' })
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
