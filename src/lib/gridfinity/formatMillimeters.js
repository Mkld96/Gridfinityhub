/**
 * Presentation-layer millimeter formatting (does not alter geometry values).
 */
export function formatMillimeters(value, maximumFractionDigits = 1) {
  if (value == null || !Number.isFinite(Number(value))) {
    return '—'
  }

  const factor = 10 ** maximumFractionDigits
  const rounded = Math.round(Number(value) * factor) / factor
  return String(parseFloat(rounded.toFixed(maximumFractionDigits)))
}

/** Round for visible inputs / “use recommended” without changing internal calculations. */
export function roundMillimetersForDisplay(value, decimalPlaces = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }

  const factor = 10 ** decimalPlaces
  return Math.round(value * factor) / factor
}
