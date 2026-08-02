import { formatMm } from '../gridfinity/formatMillimeters.js'
import { buildExportFilename } from './buildExportFilename.js'
import { computeExportMeshDimensionsMm } from './computeExportMeshDimensions.js'
import { GeometryMode } from './geometryMode.js'

export const ExportPhase = {
  IDLE: 'idle',
  PREPARING_CUTTERS: 'preparing-cutters',
  COMBINING_CUTTERS: 'combining-cutters',
  GENERATING_MODEL: 'generating-model',
  VALIDATING: 'validating',
  EXPORTING: 'exporting',
  COMPLETE: 'complete',
  FAILED: 'failed',
  /** @deprecated Use granular export phases. */
  PREPARING: 'preparing-cutters',
}

export function getExportButtonLabel(phase) {
  switch (phase) {
    case ExportPhase.PREPARING_CUTTERS:
      return 'Preparing cutters…'
    case ExportPhase.COMBINING_CUTTERS:
      return 'Combining cutters…'
    case ExportPhase.GENERATING_MODEL:
      return 'Generating model…'
    case ExportPhase.VALIDATING:
      return 'Validating…'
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
    phase === ExportPhase.PREPARING_CUTTERS ||
    phase === ExportPhase.COMBINING_CUTTERS ||
    phase === ExportPhase.GENERATING_MODEL ||
    phase === ExportPhase.VALIDATING ||
    phase === ExportPhase.EXPORTING
  )
}

function normalizeExactStatusLabel(geometryMode, isExactStale, enabledObjectCount = 1) {
  if (enabledObjectCount >= 2) {
    return 'Exact model generated during export'
  }
  if (geometryMode === GeometryMode.ERROR) {
    return 'Failed'
  }
  if (geometryMode === GeometryMode.GENERATING_EXACT) {
    return 'Updating…'
  }
  if (geometryMode === GeometryMode.EXACT_READY && !isExactStale) {
    return 'Ready'
  }
  return 'Editing'
}

export function buildExportSummary({
  gridX,
  gridY,
  authoritativeGeometry,
  geometryMode,
  isExactStale,
  sourceFileName,
  enabledObjectCount = 1,
}) {
  const dimensions = computeExportMeshDimensionsMm(authoritativeGeometry)

  return {
    gridLabel: `${gridX} × ${gridY}`,
    sizeLabel: dimensions
      ? `${formatMm(dimensions.x)} × ${formatMm(dimensions.z)} × ${formatMm(dimensions.y)} mm`
      : '—',
    cutoutStatusLabel: normalizeExactStatusLabel(
      geometryMode,
      isExactStale,
      enabledObjectCount,
    ),
    formatLabel: 'STL',
    objectsLabel: String(Math.max(1, enabledObjectCount)),
    filenameLabel: buildExportFilename(sourceFileName, gridX, gridY, {
      multiObject: enabledObjectCount > 1,
    }),
  }
}
