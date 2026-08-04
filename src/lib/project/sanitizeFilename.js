import { DEFAULT_PROJECT_NAME } from './projectName.js'

const INVALID_FILENAME_CHARS = /[<>:"/\\|?*]/g
const TRAILING_PERIOD_OR_SPACE = /[.\s]+$/g

/**
 * Sanitize a human-readable label for use in download filenames.
 * Preserves readable spacing; removes Windows-invalid characters.
 */
export function sanitizeFilename(name, fallback = DEFAULT_PROJECT_NAME) {
  let sanitized = String(name ?? '')
    .replace(INVALID_FILENAME_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(TRAILING_PERIOD_OR_SPACE, '')

  if (!sanitized) {
    if (fallback === name || !fallback) {
      return 'Untitled project'
    }
    return sanitizeFilename(fallback, 'Untitled project')
  }

  return sanitized
}

export function buildProjectFileDownloadName(projectName) {
  return `${sanitizeFilename(projectName)}.gfh.json`
}

export function buildStlDownloadName(projectName) {
  return `${sanitizeFilename(projectName)}.stl`
}
