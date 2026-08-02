import {
  applyWorldTranslationToObject,
  computeObjectWorldBounds,
  computeObjectsWorldBounds,
  getAxisComponent,
} from './objectWorldBounds.js'

export const ALIGN_FEATURE = {
  MIN: 'min',
  CENTER: 'center',
  MAX: 'max',
}

function featureValue(bounds, axis, feature) {
  if (feature === ALIGN_FEATURE.MIN) {
    return getAxisComponent(bounds.min, axis)
  }
  if (feature === ALIGN_FEATURE.MAX) {
    return getAxisComponent(bounds.max, axis)
  }
  return getAxisComponent(bounds.center, axis)
}

function axisDelta(axis, value) {
  const delta = { x: 0, y: 0, z: 0 }
  if (axis === 'x' || axis === 'X') {
    delta.x = value
  } else if (axis === 'y' || axis === 'Y') {
    delta.y = value
  } else {
    delta.z = value
  }
  return delta
}

/**
 * Align selected objects to the primary object's chosen feature on an axis.
 * Primary stays fixed; others receive translation patches.
 */
export function alignObjectsToPrimary({
  objects,
  selectedIds,
  primaryId,
  axis,
  feature = ALIGN_FEATURE.CENTER,
  binPreview,
}) {
  const selected = (objects ?? []).filter((object) =>
    selectedIds.includes(object.id),
  )
  const primary = selected.find((object) => object.id === primaryId)
  if (!primary || selected.length < 2 || !binPreview) {
    return new Map()
  }

  const primaryBounds = computeObjectWorldBounds(primary, binPreview)
  if (!primaryBounds) {
    return new Map()
  }

  const target = featureValue(primaryBounds, axis, feature)
  /** @type {Map<string, { position?: object, recessMm?: number }>} */
  const patches = new Map()

  for (const object of selected) {
    if (object.id === primaryId) {
      continue
    }
    const bounds = computeObjectWorldBounds(object, binPreview)
    if (!bounds) {
      continue
    }
    const deltaValue = target - featureValue(bounds, axis, feature)
    if (Math.abs(deltaValue) < 1e-6) {
      continue
    }
    patches.set(
      object.id,
      applyWorldTranslationToObject(object, axisDelta(axis, deltaValue), binPreview),
    )
  }

  return patches
}

/**
 * Equal center-to-center spacing. First and last stay fixed.
 */
export function distributeEqualCenters({
  objects,
  selectedIds,
  axis,
  binPreview,
}) {
  const selected = (objects ?? []).filter((object) =>
    selectedIds.includes(object.id),
  )
  if (selected.length < 3 || !binPreview) {
    return new Map()
  }

  const entries = selected
    .map((object) => ({
      object,
      bounds: computeObjectWorldBounds(object, binPreview),
    }))
    .filter((entry) => entry.bounds)
    .sort(
      (a, b) =>
        getAxisComponent(a.bounds.center, axis) -
        getAxisComponent(b.bounds.center, axis),
    )

  const first = getAxisComponent(entries[0].bounds.center, axis)
  const last = getAxisComponent(entries[entries.length - 1].bounds.center, axis)
  const step = (last - first) / (entries.length - 1)
  /** @type {Map<string, { position?: object, recessMm?: number }>} */
  const patches = new Map()

  for (let index = 1; index < entries.length - 1; index += 1) {
    const { object, bounds } = entries[index]
    const deltaValue = first + step * index - getAxisComponent(bounds.center, axis)
    if (Math.abs(deltaValue) < 1e-6) {
      continue
    }
    patches.set(
      object.id,
      applyWorldTranslationToObject(object, axisDelta(axis, deltaValue), binPreview),
    )
  }

  return patches
}

/**
 * Equal surface-to-surface gaps within the current first→last span.
 * First and last stay fixed; middle objects are repositioned.
 */
export function distributeEqualGaps({
  objects,
  selectedIds,
  axis,
  binPreview,
}) {
  const selected = (objects ?? []).filter((object) =>
    selectedIds.includes(object.id),
  )
  if (selected.length < 3 || !binPreview) {
    return new Map()
  }

  const entries = selected
    .map((object) => ({
      object,
      bounds: computeObjectWorldBounds(object, binPreview),
    }))
    .filter((entry) => entry.bounds)
    .sort(
      (a, b) =>
        getAxisComponent(a.bounds.center, axis) -
        getAxisComponent(b.bounds.center, axis),
    )

  const firstMin = getAxisComponent(entries[0].bounds.min, axis)
  const lastMax = getAxisComponent(entries[entries.length - 1].bounds.max, axis)
  const totalSize = entries.reduce(
    (sum, entry) => sum + getAxisComponent(entry.bounds.size, axis),
    0,
  )
  const gap = (lastMax - firstMin - totalSize) / (entries.length - 1)

  /** @type {Map<string, { position?: object, recessMm?: number }>} */
  const patches = new Map()
  let cursor = firstMin

  for (let index = 0; index < entries.length; index += 1) {
    const { object, bounds } = entries[index]
    const size = getAxisComponent(bounds.size, axis)
    const targetMin = cursor
    const deltaValue = targetMin - getAxisComponent(bounds.min, axis)

    if (index > 0 && index < entries.length - 1 && Math.abs(deltaValue) >= 1e-6) {
      patches.set(
        object.id,
        applyWorldTranslationToObject(object, axisDelta(axis, deltaValue), binPreview),
      )
    }

    cursor = targetMin + size + gap
  }

  return patches
}

/**
 * Exact surface-to-surface gap. Spatial order preserved; first object fixed.
 * Gap is clamped to >= 0.
 */
export function applyExactGap({
  objects,
  selectedIds,
  axis,
  gapMm,
  binPreview,
}) {
  const gap = Math.max(0, Number(gapMm) || 0)
  const selected = (objects ?? []).filter((object) =>
    selectedIds.includes(object.id),
  )
  if (selected.length < 2 || !binPreview) {
    return new Map()
  }

  const entries = selected
    .map((object) => ({
      object,
      bounds: computeObjectWorldBounds(object, binPreview),
    }))
    .filter((entry) => entry.bounds)
    .sort(
      (a, b) =>
        getAxisComponent(a.bounds.center, axis) -
        getAxisComponent(b.bounds.center, axis),
    )

  /** @type {Map<string, { position?: object, recessMm?: number }>} */
  const patches = new Map()
  let previousMax = getAxisComponent(entries[0].bounds.max, axis)

  for (let index = 1; index < entries.length; index += 1) {
    const { object, bounds } = entries[index]
    const targetMin = previousMax + gap
    const deltaValue = targetMin - getAxisComponent(bounds.min, axis)

    if (Math.abs(deltaValue) >= 1e-6) {
      patches.set(
        object.id,
        applyWorldTranslationToObject(object, axisDelta(axis, deltaValue), binPreview),
      )
    }

    previousMax = targetMin + getAxisComponent(bounds.size, axis)
  }

  return patches
}

function axisGap(a, b, axis) {
  const aMin = getAxisComponent(a.min, axis)
  const aMax = getAxisComponent(a.max, axis)
  const bMin = getAxisComponent(b.min, axis)
  const bMax = getAxisComponent(b.max, axis)
  if (aMax < bMin) {
    return bMin - aMax
  }
  if (bMax < aMin) {
    return aMin - bMax
  }
  return 0
}

/**
 * Measurement summary for selected objects.
 */
export function computeSelectionMeasurements({
  objects,
  selectedIds,
  binPreview,
}) {
  const selected = (objects ?? []).filter((object) =>
    selectedIds.includes(object.id),
  )
  const boundsList = computeObjectsWorldBounds(selected, binPreview)
  if (boundsList.length < 2) {
    return null
  }

  if (boundsList.length === 2) {
    const [a, b] = boundsList
    const delta = {
      x: b.center.x - a.center.x,
      y: b.center.y - a.center.y,
      z: b.center.z - a.center.z,
    }
    const gaps = {
      x: axisGap(a, b, 'x'),
      y: axisGap(a, b, 'y'),
      z: axisGap(a, b, 'z'),
    }
    const positiveGaps = Object.entries(gaps)
      .map(([axis, value]) => ({ axis, value }))
      .filter((entry) => entry.value > 1e-4)
      .sort((left, right) => left.value - right.value)

    return {
      count: 2,
      delta,
      gaps,
      shortestGap: positiveGaps[0] ?? null,
    }
  }

  return {
    count: boundsList.length,
    delta: null,
    gaps: null,
    shortestGap: null,
  }
}
