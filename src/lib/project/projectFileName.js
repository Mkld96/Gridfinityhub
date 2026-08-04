import { buildProjectFileDownloadName } from './sanitizeFilename.js'

export function buildProjectDownloadFilename(projectName) {
  return buildProjectFileDownloadName(projectName)
}
