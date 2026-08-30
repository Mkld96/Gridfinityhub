/** @typedef {'REPAIRABLE_SMALL_BOUNDARIES' | 'UNSAFE_OPEN_BOUNDARIES' | 'NON_MANIFOLD_CUTTER' | 'EMPTY_CUTTER' | 'INVALID_TRIANGLES' | 'OUTER_SHELL_TOO_COMPLEX' | 'OUTER_SHELL_NOT_MANIFOLD'} CutterPreparationErrorCode */

export const CutterPreparationErrorCode = {
  REPAIRABLE_SMALL_BOUNDARIES: 'REPAIRABLE_SMALL_BOUNDARIES',
  UNSAFE_OPEN_BOUNDARIES: 'UNSAFE_OPEN_BOUNDARIES',
  NON_MANIFOLD_CUTTER: 'NON_MANIFOLD_CUTTER',
  EMPTY_CUTTER: 'EMPTY_CUTTER',
  INVALID_TRIANGLES: 'INVALID_TRIANGLES',
  OUTER_SHELL_TOO_COMPLEX: 'OUTER_SHELL_TOO_COMPLEX',
  OUTER_SHELL_NOT_MANIFOLD: 'OUTER_SHELL_NOT_MANIFOLD',
}

export const UNSAFE_OPEN_BOUNDARIES_MESSAGE =
  'This STL contains openings that cannot be repaired safely automatically.'

/**
 * @param {CutterPreparationErrorCode | string} code
 * @param {string} message
 * @param {{ repairReport?: object, boundaryDiagnostics?: object, diagnostics?: object }} [details]
 */
export function createCutterPreparationError(code, message, details = {}) {
  const error = new Error(message)
  error.code = code
  if (details.repairReport) {
    error.repairReport = details.repairReport
  }
  if (details.boundaryDiagnostics) {
    error.boundaryDiagnostics = details.boundaryDiagnostics
  }
  if (details.diagnostics) {
    error.diagnostics = details.diagnostics
  }
  return error
}

export function classifyMeshPreparationFailure(edgeStats) {
  if (edgeStats.boundaryEdgeCount > 0) {
    return CutterPreparationErrorCode.UNSAFE_OPEN_BOUNDARIES
  }
  if (edgeStats.nonManifoldEdgeCount > 0) {
    return CutterPreparationErrorCode.NON_MANIFOLD_CUTTER
  }
  return CutterPreparationErrorCode.INVALID_TRIANGLES
}
