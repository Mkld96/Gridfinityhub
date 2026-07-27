import * as THREE from 'three'
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js'
import { prepareBooleanCutoutExportGeometry } from './prepareBooleanCutoutExportGeometry.js'
import { validateBooleanCutoutForExport } from './validateBooleanCutoutExport.js'

export function buildBooleanCutoutExportFilename(
  sourceFileName,
  gridX,
  gridY,
) {
  const stem = sanitizeFilenameStem(sourceFileName ?? 'model')
  return `${stem}_${gridX}x${gridY}_gridfinity.stl`
}

function sanitizeFilenameStem(fileName) {
  const withoutExt = String(fileName).replace(/\.stl$/i, '').trim()
  const sanitized = withoutExt
    .replace(/[^\w\-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
  return sanitized.length > 0 ? sanitized : 'model'
}

/**
 * Export authoritative indexed boolean cutout (clone + print alignment + binary STL).
 */
export function exportBooleanCutoutStl({
  authoritativeGeometry,
  sourceFileName,
  gridX,
  gridY,
}) {
  const validation = validateBooleanCutoutForExport(authoritativeGeometry)
  if (!validation.ok) {
    throw new Error(validation.message)
  }

  if (validation.diagnostics) {
    console.info('[boolean cutout export validation]', validation.diagnostics)
  }

  const exportGeometry = prepareBooleanCutoutExportGeometry(authoritativeGeometry)

  try {
    const mesh = new THREE.Mesh(exportGeometry)
    const exporter = new STLExporter()
    const buffer = exporter.parse(mesh, { binary: true })
    const filename = buildBooleanCutoutExportFilename(
      sourceFileName,
      gridX,
      gridY,
    )

    downloadBinaryStl(buffer, filename)

    return {
      filename,
      triangleCount: validation.triangleCount,
      diagnostics: validation.diagnostics,
    }
  } finally {
    exportGeometry.dispose()
  }
}

function downloadBinaryStl(buffer, filename) {
  const blob = new Blob([buffer], { type: 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
