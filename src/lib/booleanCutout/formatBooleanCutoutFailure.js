import {
  formatCutterDiagnostics,
  formatRepairReport,
} from './cutterMeshDiagnostics.js'
import { CutterPreparationErrorCode } from './cutterPreparationErrors.js'
import {
  OUTER_SHELL_TOO_COMPLEX_GUIDANCE,
  OUTER_SHELL_TOO_COMPLEX_MESSAGE,
} from './outerShellComplexity.js'

export const BOOLEAN_CUTOUT_NOT_WATERTIGHT =
  'This STL is not watertight and cannot be used for boolean cutout generation.'

export const BOOLEAN_CUTOUT_REPAIR_GUIDANCE =
  'Repair the STL in your slicer or CAD tool, then upload it again.'

export const BOOLEAN_CUTOUT_UNSAFE_OPEN_PRIMARY =
  "This STL has open geometry and can't be used for a cutout yet."

export const BOOLEAN_CUTOUT_UNSAFE_OPEN_GUIDANCE =
  'Repair the STL or use a watertight version.'

/**
 * User-facing boolean cutout failure with optional expandable technical details.
 */
export function formatBooleanCutoutFailure(error, diagnosticsOverride) {
  const diagnostics = diagnosticsOverride ?? error?.diagnostics ?? null
  const repairReport = error?.repairReport ?? diagnostics?.repairReport ?? null
  const boundaryDiagnostics =
    error?.boundaryDiagnostics ?? repairReport?.boundaryDiagnostics ?? null
  const meshValidityFailure = isMeshValidityFailure(error, diagnostics, repairReport)

  return {
    primary: resolvePrimaryMessage(error, meshValidityFailure),
    guidance: resolveGuidanceMessage(error, meshValidityFailure),
    technicalDetails: buildTechnicalDetails(
      error,
      diagnostics,
      repairReport,
      boundaryDiagnostics,
    ),
    code: error?.code ?? null,
  }
}

function resolvePrimaryMessage(error, meshValidityFailure) {
  if (error?.code === CutterPreparationErrorCode.OUTER_SHELL_TOO_COMPLEX) {
    return OUTER_SHELL_TOO_COMPLEX_MESSAGE
  }

  if (error?.code === CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES) {
    return BOOLEAN_CUTOUT_UNSAFE_OPEN_PRIMARY
  }

  if (meshValidityFailure) {
    return BOOLEAN_CUTOUT_NOT_WATERTIGHT
  }

  return summarizeNonMeshError(error)
}

function resolveGuidanceMessage(error, meshValidityFailure) {
  if (error?.code === CutterPreparationErrorCode.OUTER_SHELL_TOO_COMPLEX) {
    return OUTER_SHELL_TOO_COMPLEX_GUIDANCE
  }

  if (error?.code === CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES) {
    return BOOLEAN_CUTOUT_UNSAFE_OPEN_GUIDANCE
  }

  if (meshValidityFailure) {
    return BOOLEAN_CUTOUT_REPAIR_GUIDANCE
  }

  return null
}

function isMeshValidityFailure(error, diagnostics, repairReport) {
  if (error?.code === CutterPreparationErrorCode.OUTER_SHELL_TOO_COMPLEX) {
    return false
  }

  if (error?.code === CutterPreparationErrorCode.OUTER_SHELL_NOT_MANIFOLD) {
    return true
  }

  if (repairReport) {
    return true
  }

  const code = error?.code ?? error?.name
  if (
    code === CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES ||
    code === CutterPreparationErrorCode.NON_MANIFOLD_CUTTER ||
    code === CutterPreparationErrorCode.OUTER_SHELL_NOT_MANIFOLD ||
    code === 'NotManifold' ||
    code === 'ManifoldError'
  ) {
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

function buildTechnicalDetails(
  error,
  diagnostics,
  repairReport,
  boundaryDiagnostics,
) {
  const lines = []

  if (boundaryDiagnostics) {
    lines.push(`Boundary loop count: ${boundaryDiagnostics.boundaryLoopCount}`)
    lines.push(`Repairable loop count: ${boundaryDiagnostics.repairableLoopCount}`)
    lines.push(`Unsafe loop count: ${boundaryDiagnostics.unsafeLoopCount}`)
    lines.push(
      `Largest boundary loop edge count: ${boundaryDiagnostics.largestBoundaryLoopEdgeCount}`,
    )
    lines.push(
      `Largest boundary loop perimeter: ${boundaryDiagnostics.largestBoundaryLoopPerimeter}`,
    )
    lines.push(
      `Smallest boundary loop perimeter: ${boundaryDiagnostics.smallestBoundaryLoopPerimeter}`,
    )
    if (typeof boundaryDiagnostics.openEdgeCount === 'number') {
      lines.push(`Open edge count: ${boundaryDiagnostics.openEdgeCount}`)
    }
  } else if (repairReport) {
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
    lines.push(`Preparation error code: ${error.code}`)
  }

  return [...new Set(lines.filter(Boolean))].join('\n')
}
