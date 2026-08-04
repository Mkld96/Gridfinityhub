/**
 * Shared parsing, clamping, and display formatting for slider + number fields.
 */

export function decimalPlacesForStep(step) {
  if (!Number.isFinite(step) || step <= 0) {
    return 0
  }
  const stepText = String(step)
  const dotIndex = stepText.indexOf('.')
  if (dotIndex === -1) {
    return 0
  }
  return stepText.length - dotIndex - 1
}

export function roundToDecimalPlaces(value, decimalPlaces) {
  if (!Number.isFinite(value)) {
    return value
  }
  const factor = 10 ** decimalPlaces
  return Math.round(value * factor) / factor
}

export function snapToStep(value, step, min) {
  if (!Number.isFinite(step) || step <= 0) {
    return value
  }
  const places = decimalPlacesForStep(step)
  const snapped =
    min + Math.round((value - min) / step) * step
  return roundToDecimalPlaces(snapped, places)
}

export function clampNumericValue(value, min, max, step) {
  if (!Number.isFinite(value)) {
    return min
  }
  const clamped = Math.min(max, Math.max(min, value))
  return snapToStep(clamped, step, min)
}

export function formatNumericFieldValue(value, step) {
  if (!Number.isFinite(value)) {
    return ''
  }
  const places = decimalPlacesForStep(step)
  const rounded = roundToDecimalPlaces(value, places)
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: places,
    useGrouping: false,
  }).format(rounded)
}

/**
 * @returns {{ ok: true, value: number } | { ok: false, reason: 'empty' | 'invalid' }}
 */
export function parseNumericFieldInput(text, { min, max, step }) {
  const trimmed = String(text ?? '').trim()
  if (trimmed === '' || trimmed === '-' || trimmed === '+' || trimmed === '.') {
    return { ok: false, reason: 'empty' }
  }

  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) {
    return { ok: false, reason: 'invalid' }
  }

  return {
    ok: true,
    value: clampNumericValue(parsed, min, max, step),
  }
}

export function valuesEqualForStep(a, b, step) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    return false
  }
  const places = decimalPlacesForStep(step)
  return roundToDecimalPlaces(a, places) === roundToDecimalPlaces(b, places)
}
