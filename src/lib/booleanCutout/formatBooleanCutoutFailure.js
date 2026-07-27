import {
  formatCutterDiagnostics,
  formatRepairReport,
} from './cutterMeshDiagnostics.js'

export const BOOLEAN_CUTOUT_NOT_WATERTIGHT =
  'This STL is not watertight and cannot be used for boolean cutout generation.'

export const BOOLEAN_CUTOUT_REPAIR_GUIDANCE =
  'Repair the STL in your slicer or CAD tool, then upload it again.'

/**
 * User-facing boolean cutout failure with optional expandable technical details.
 */
export function formatBooleanCutoutFailure(error, diagnosticsOverride) {
  const diagnostics = diagnosticsOverride ?? error?.diagnostics ?? null
  const repairReport = error?.repairReport ?? diagnostics?.repairReport ?? null
  const meshValidityFailure = isMeshValidityFailure(error, diagnostics, repairReport)

  return {
    primary: meshValidityFailure
      ? BOOLEAN_CUTOUT_NOT_WATERTIGHT
      : summarizeNonMeshError(error),
    guidance: meshValidityFailure ? BOOLEAN_CUTOUT_REPAIR_GUIDANCE : null,
    technicalDetails: buildTechnicalDetails(error, diagnostics, repairReport),
  }
}

function isMeshValidityFailure(error, diagnostics, repairReport) {
  if (repairReport) {
    return true
  }

  const code = error?.code ?? error?.name
  if (code === 'NotManifold' || code === 'ManifoldError') {
    return true
  }

  const message = error?.message ?? ''
  if (
    /not be repaired safely|stays open|NotManifold|open after|openings that cannot/i.test(
      message,
    )
  ) {
    return true
  }

  if (
    typeof diagnostics?.boundaryEdgeCount === 'number' &&
    diagnostics.boundaryEdgeCount > 0
  ) {
    return true
  }

  return false
}

function summarizeNonMeshError(error) {
  const message = error?.message?.trim()
  if (!message) {
    return 'Boolean cutout generation failed.'
  }

  return message.split('(')[0].trim() || 'Boolean cutout generation failed.'
}

function buildTechnicalDetails(error, diagnostics, repairReport) {
  const lines = []

  if (repairReport) {
    lines.push(`Boundary loop count: ${repairReport.totalBoundaryLoops}`)
    lines.push(
      `Boundary edge count (before repair): ${repairReport.boundaryEdgesBeforeRepair}`,
    )
    lines.push(
      `Boundary edge count (after repair): ${repairReport.boundaryEdgesAfterRepair}`,
    )
    lines.push(
      `Non-manifold edge count (after repair): ${repairReport.nonManifoldEdgesAfterRepair}`,
    )
    lines.push(`Repaired loop count: ${repairReport.repairedLoops}`)
  } else if (diagnostics) {
    if (typeof diagnostics.boundaryEdgeCount === 'number') {
      lines.push(`Boundary edge count: ${diagnostics.boundaryEdgeCount}`)
    }
    if (typeof diagnostics.nonManifoldEdgeCount === 'number') {
      lines.push(`Non-manifold edge count: ${diagnostics.nonManifoldEdgeCount}`)
    }
  }

  const repairText = formatRepairReport(repairReport ?? diagnostics?.repairReport)
  if (repairText) {
    lines.push(repairText)
  }

  const cutterText = formatCutterDiagnostics(diagnostics)
  if (cutterText) {
    lines.push(cutterText)
  }

  if (error?.code) {
    lines.push(`Manifold error code: ${error.code}`)
  }

  return [...new Set(lines.filter(Boolean))].join('\n')
}
