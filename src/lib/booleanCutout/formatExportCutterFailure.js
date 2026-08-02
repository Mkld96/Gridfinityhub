/**
 * User-facing export failure for a specific cutter object.
 */
export function formatExportCutterFailure(error) {
  const name =
    error?.objectName ??
    error?.sourceFileName ??
    error?.objectId ??
    'object'
  const stage = error?.stage ?? 'preparation'
  const message = error?.message?.trim() || 'Unknown error'
  return `Cutout failed for ${name} during ${stage}: ${message}`
}
