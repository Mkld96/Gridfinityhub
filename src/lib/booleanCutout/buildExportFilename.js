import { buildStlDownloadName } from '../project/sanitizeFilename.js'

/**
 * Safe STL filename. When projectName is provided, uses the sanitized project name.
 * Otherwise falls back to gridfinity_{gridX}x{gridY}_{model-stem}.stl
 */
export function buildExportFilename(
  sourceFileName,
  gridX,
  gridY,
  { multiObject = false, projectName = null } = {},
) {
  if (projectName) {
    return buildStlDownloadName(projectName)
  }

  const gridPart = `${Math.max(1, Number(gridX) || 1)}x${Math.max(1, Number(gridY) || 1)}`

  if (multiObject) {
    return `gridfinity_${gridPart}_multi-cutout.stl`
  }

  const stem = sanitizeModelStem(sourceFileName)

  if (stem) {
    return `gridfinity_${gridPart}_${stem}.stl`
  }

  return `gridfinity_${gridPart}_cutout.stl`
}

/** @deprecated Use {@link buildExportFilename}. */
export function buildBooleanCutoutExportFilename(
  sourceFileName,
  gridX,
  gridY,
) {
  return buildExportFilename(sourceFileName, gridX, gridY)
}

export function sanitizeModelStem(fileName) {
  if (fileName == null || String(fileName).trim() === '') {
    return ''
  }

  const withoutExt = String(fileName).replace(/\.[^.\\/]+$/, '').trim().toLowerCase()
  const sanitized = withoutExt
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')

  return sanitized
}
