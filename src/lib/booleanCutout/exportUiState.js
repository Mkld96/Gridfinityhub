import { formatMm } from '../gridfinity/formatMillimeters.js'
import { buildExportFilename } from './buildExportFilename.js'
import { getEnabledCutoutObjects } from '../cutoutObjects/cutoutObjectState.js'
import { computeExportMeshDimensionsMm } from './computeExportMeshDimensions.js'

export const ExportPhase = {
  IDLE: 'idle',
  PREPARING: 'preparing',
  EXPORTING: 'exporting',
  COMPLETE: 'complete',
  FAILED: 'failed',
}

export function getExportButtonLabel(phase) {
  switch (phase) {
    case ExportPhase.PREPARING:
      return 'Preparing…'
    case ExportPhase.EXPORTING:
      return 'Exporting…'
    case ExportPhase.COMPLETE:
      return 'Export complete'
    case ExportPhase.FAILED:
      return 'Try again'
    default:
      return 'Export STL'
  }
}

export function isExportInProgress(phase) {
  return (
    phase === ExportPhase.PREPARING || phase === ExportPhase.EXPORTING
  )
}

function normalizeCutoutStatusLabel(label) {
  if (!label || label === '—') {
    return '—'
  }
  if (label === 'Failed') {
    return 'Failed'
  }
  if (label === 'Ready') {
    return 'Ready'
  }
  return 'Updating'
}

export function buildExportSummary({
  gridX,
  gridY,
  authoritativeGeometry,
  cutoutStatusLabel,
  sourceFileName,
  enabledObjectCount = 1,
}) {
  const dimensions = computeExportMeshDimensionsMm(authoritativeGeometry)

  return {
    gridLabel: `${gridX} × ${gridY}`,
    sizeLabel: dimensions
      ? `${formatMm(dimensions.x)} × ${formatMm(dimensions.z)} × ${formatMm(dimensions.y)} mm`
      : '—',
    cutoutStatusLabel: normalizeCutoutStatusLabel(cutoutStatusLabel),
    formatLabel: 'STL',
    objectsLabel: String(Math.max(1, enabledObjectCount)),
    filenameLabel: buildExportFilename(sourceFileName, gridX, gridY, {
      multiObject: enabledObjectCount > 1,
    }),
  }
}
