/**
 * Presentation-layer millimeter formatting (does not alter geometry values).
 */

/** @param {unknown} value */
export function formatMm(value) {
  if (value == null || !Number.isFinite(Number(value))) {
    return '—'
  }

  const rounded = Math.round(Number(value) * 10) / 10

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  }).format(rounded)
}

/** @deprecated Prefer {@link formatMm}. */
export function formatMillimeters(value) {
  return formatMm(value)
}

/** Round for visible inputs / “use recommended” without changing internal calculations. */
export function roundMillimetersForDisplay(value, decimalPlaces = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0
  }

  const factor = 10 ** decimalPlaces
  return Math.round(value * factor) / factor
}
