/**
 * User-facing export validation messages (technical details logged separately).
 */
export function formatExportValidationUserMessage(validation) {
  if (!validation) {
    return 'The cutout could not be validated for export.'
  }

  if (validation.reason === 'missing-geometry') {
    return 'No cutout is ready to export yet.'
  }

  if (validation.reason === 'invalid-coordinates') {
    return 'The cutout mesh contains invalid coordinates.'
  }

  if (validation.reason === 'invalid-bounds') {
    return 'The cutout mesh bounds are invalid.'
  }

  if (validation.reason === 'no-triangles') {
    return 'The cutout mesh has no printable surfaces.'
  }

  const diagnostics = validation.diagnostics ?? {}
  const degenerate = diagnostics.degenerateTriangleCount
  const repeated = diagnostics.repeatedIndexTriangleCount
  const invalidIndex = diagnostics.invalidIndexCount
  const components = diagnostics.connectedComponentCount
  const boundary = diagnostics.boundaryEdgeCount
  const nonManifold = diagnostics.nonManifoldEdgeCount

  if (degenerate != null && degenerate > 0) {
    return `Export failed: generated mesh contains ${degenerate} degenerate triangles.`
  }

  if (repeated != null && repeated > 0) {
    return `Export failed: generated mesh contains ${repeated} repeated-index triangles.`
  }

  if (invalidIndex != null && invalidIndex > 0) {
    return `Export failed: generated mesh contains ${invalidIndex} invalid triangle indices.`
  }

  if (components != null && components !== 1) {
    return 'The cutout is split into separate pieces and cannot be exported as one model.'
  }

  if (boundary != null && boundary !== 0) {
    return 'The cutout mesh is not watertight and cannot be exported safely.'
  }

  if (nonManifold != null && nonManifold !== 0) {
    return 'The cutout mesh has invalid edges and cannot be exported safely.'
  }

  return validation.message ?? 'The cutout failed validation and cannot be exported.'
}

export function logExportValidationDiagnostics(validation, context = 'export') {
  if (import.meta.env.DEV !== true || !validation?.diagnostics) {
    return
  }
  console.info(`[${context} validation]`, validation.diagnostics)
}
