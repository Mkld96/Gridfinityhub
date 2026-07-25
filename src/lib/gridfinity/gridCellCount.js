export const GRID_CELL_MIN = 1
export const GRID_CELL_MAX = 12

export function clampGridCellCount(value, fallback = GRID_CELL_MIN) {
  const parsed = Number.parseInt(String(value), 10)
  if (!Number.isFinite(parsed)) {
    return fallback
  }
  return Math.min(GRID_CELL_MAX, Math.max(GRID_CELL_MIN, parsed))
}

/** Commit draft text to a grid cell count (used on blur / Enter). */
export function commitGridCellDraft(value, fallback = GRID_CELL_MIN) {
  const trimmed = String(value).trim()
  if (trimmed === '') {
    return fallback
  }
  return clampGridCellCount(trimmed, fallback)
}
