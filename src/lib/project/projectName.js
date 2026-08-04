export const DEFAULT_PROJECT_NAME = 'Untitled project'
export const MAX_PROJECT_NAME_LENGTH = 80

/**
 * Normalize a visible project name for in-app display and persistence.
 * Does not apply filename sanitization.
 */
export function normalizeProjectName(input, fallback = DEFAULT_PROJECT_NAME) {
  const trimmed = String(input ?? '').trim()
  if (!trimmed) {
    return fallback || DEFAULT_PROJECT_NAME
  }
  if (trimmed.length <= MAX_PROJECT_NAME_LENGTH) {
    return trimmed
  }
  return trimmed.slice(0, MAX_PROJECT_NAME_LENGTH)
}

/**
 * Commit an edited project name, falling back to the previous committed value.
 */
export function commitProjectNameValue(input, previousCommittedName) {
  const fallback =
    previousCommittedName?.trim() || DEFAULT_PROJECT_NAME
  return normalizeProjectName(input, fallback)
}
