/** Snap threshold in world millimeters. */
export const ALIGNMENT_SNAP_THRESHOLD_MM = 1.5

/** Extra distance required to release an active alignment snap (hysteresis). */
export const ALIGNMENT_SNAP_HYSTERESIS_MM = 0.75

/** Equal edge-gap snap threshold in world millimeters. */
export const EQUAL_GAP_SNAP_THRESHOLD_MM = 1.5

/** Distance required to release an active equal-gap snap. */
export const EQUAL_GAP_RELEASE_THRESHOLD_MM = 2.5

/**
 * @typedef {{
 *   axis: 'x' | 'y' | 'z',
 *   feature: 'center' | 'min' | 'max',
 *   target: number,
 *   otherObjectId: string,
 *   label: string,
 * }} AlignmentSnapCandidate
 */

/**
 * @typedef {{
 *   type: 'equalGap',
 *   axis: 'x' | 'y' | 'z',
 *   mode: 'middle' | 'continuationEnd' | 'continuationStart',
 *   delta: number,
 *   distance: number,
 *   targetGap: number,
 *   leftObjectId: string | null,
 *   rightObjectId: string | null,
 *   referenceObjectIds: string[],
 *   currentGaps: { left: number | null, right: number | null },
 *   label: string,
 * }} EqualGapSnapCandidate
 */

/**
 * @typedef {AlignmentSnapCandidate & {
 *   type: 'alignment',
 *   delta: number,
 *   distance: number,
 * }} AlignmentDragSnapCandidate
 */

/** @type {EqualGapSnapCandidate | AlignmentDragSnapCandidate | null} */
let lastLoggedSnapCandidate = null

function featureLabel(feature) {
  if (feature === 'min') return 'Min'
  if (feature === 'max') return 'Max'
  return 'Center'
}

function formatGapMm(value) {
  const rounded = Math.round(value * 10) / 10
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

function snapMatchesActive(activeSnap, candidate) {
  if (!activeSnap || !candidate) {
    return false
  }
  if (activeSnap.type === 'equalGap' && candidate.type === 'equalGap') {
    return (
      activeSnap.axis === candidate.axis &&
      activeSnap.mode === candidate.mode &&
      activeSnap.leftObjectId === candidate.leftObjectId &&
      activeSnap.rightObjectId === candidate.rightObjectId
    )
  }
  if (activeSnap.type === 'alignment' && candidate.type === 'alignment') {
    return (
      activeSnap.axis === candidate.axis &&
      activeSnap.feature === candidate.feature &&
      activeSnap.otherObjectId === candidate.otherObjectId
    )
  }
  return false
}

function logSnapCandidateChange(candidate) {
  if (!import.meta.env?.DEV || !candidate) {
    lastLoggedSnapCandidate = candidate
    return
  }

  const signature = JSON.stringify({
    type: candidate.type,
    axis: candidate.axis,
    mode: candidate.mode ?? null,
    feature: candidate.feature ?? null,
    leftObjectId: candidate.leftObjectId ?? null,
    rightObjectId: candidate.rightObjectId ?? null,
    otherObjectId: candidate.otherObjectId ?? null,
    referenceObjectIds: candidate.referenceObjectIds ?? null,
  })

  const previousSignature = lastLoggedSnapCandidate
    ? JSON.stringify({
        type: lastLoggedSnapCandidate.type,
        axis: lastLoggedSnapCandidate.axis,
        mode: lastLoggedSnapCandidate.mode ?? null,
        feature: lastLoggedSnapCandidate.feature ?? null,
        leftObjectId: lastLoggedSnapCandidate.leftObjectId ?? null,
        rightObjectId: lastLoggedSnapCandidate.rightObjectId ?? null,
        otherObjectId: lastLoggedSnapCandidate.otherObjectId ?? null,
        referenceObjectIds: lastLoggedSnapCandidate.referenceObjectIds ?? null,
      })
    : null

  if (signature === previousSignature) {
    return
  }

  lastLoggedSnapCandidate = candidate
  console.info('[snap-candidate]', {
    snapType: candidate.type,
    axis: candidate.axis,
    mode: candidate.mode ?? null,
    movingObjectId: candidate.movingObjectId ?? null,
    referenceObjectIds:
      candidate.referenceObjectIds ??
      [candidate.leftObjectId, candidate.rightObjectId, candidate.otherObjectId].filter(Boolean),
    currentGaps: candidate.currentGaps ?? null,
    targetGap: candidate.targetGap ?? null,
    translationDelta: candidate.delta,
  })
}

function findNearestLeftNeighbor(movingBounds, otherBoundsList, axis) {
  const movingCenter = movingBounds.center[axis]
  let neighbor = null
  let bestCenter = -Infinity

  for (const other of otherBoundsList) {
    if (other.center[axis] >= movingCenter) {
      continue
    }
    if (other.center[axis] > bestCenter) {
      bestCenter = other.center[axis]
      neighbor = other
    }
  }

  return neighbor
}

function findNearestRightNeighbor(movingBounds, otherBoundsList, axis) {
  const movingCenter = movingBounds.center[axis]
  let neighbor = null
  let bestCenter = Infinity

  for (const other of otherBoundsList) {
    if (other.center[axis] <= movingCenter) {
      continue
    }
    if (other.center[axis] < bestCenter) {
      bestCenter = other.center[axis]
      neighbor = other
    }
  }

  return neighbor
}

function findSecondLeftNeighbor(movingBounds, leftNeighbor, otherBoundsList, axis) {
  if (!leftNeighbor) {
    return null
  }

  let neighbor = null
  let bestCenter = -Infinity
  for (const other of otherBoundsList) {
    if (other.objectId === leftNeighbor.objectId) {
      continue
    }
    if (other.center[axis] >= leftNeighbor.center[axis]) {
      continue
    }
    if (other.center[axis] > bestCenter) {
      bestCenter = other.center[axis]
      neighbor = other
    }
  }
  return neighbor
}

function findSecondRightNeighbor(movingBounds, rightNeighbor, otherBoundsList, axis) {
  if (!rightNeighbor) {
    return null
  }

  let neighbor = null
  let bestCenter = Infinity
  for (const other of otherBoundsList) {
    if (other.objectId === rightNeighbor.objectId) {
      continue
    }
    if (other.center[axis] <= rightNeighbor.center[axis]) {
      continue
    }
    if (other.center[axis] < bestCenter) {
      bestCenter = other.center[axis]
      neighbor = other
    }
  }
  return neighbor
}

function buildMiddleEqualGapCandidate({
  movingBounds,
  leftNeighbor,
  rightNeighbor,
  axis,
  thresholdMm,
  releaseThresholdMm,
  activeSnap,
}) {
  const movingWidth = movingBounds.max[axis] - movingBounds.min[axis]
  const leftGap = movingBounds.min[axis] - leftNeighbor.max[axis]
  const rightGap = rightNeighbor.min[axis] - movingBounds.max[axis]
  const targetGap =
    (rightNeighbor.min[axis] - leftNeighbor.max[axis] - movingWidth) / 2
  const targetMovingMin = leftNeighbor.max[axis] + targetGap
  const delta = targetMovingMin - movingBounds.min[axis]
  const gapDelta = Math.abs(leftGap - rightGap)
  const positionDelta = Math.abs(delta)
  const latched = snapMatchesActive(activeSnap, {
    type: 'equalGap',
    axis,
    mode: 'middle',
    leftObjectId: leftNeighbor.objectId,
    rightObjectId: rightNeighbor.objectId,
  })
  const threshold = latched ? releaseThresholdMm : thresholdMm

  if (positionDelta > threshold) {
    return null
  }

  return {
    type: 'equalGap',
    axis,
    mode: 'middle',
    delta,
    distance: Math.min(gapDelta, positionDelta),
    targetGap,
    leftObjectId: leftNeighbor.objectId,
    rightObjectId: rightNeighbor.objectId,
    referenceObjectIds: [leftNeighbor.objectId, rightNeighbor.objectId],
    currentGaps: { left: leftGap, right: rightGap },
    label: `Equal spacing: ${formatGapMm(targetGap)} mm`,
  }
}

function buildContinuationEndCandidate({
  movingBounds,
  leftNeighbor,
  secondLeftNeighbor,
  axis,
  thresholdMm,
  releaseThresholdMm,
  activeSnap,
}) {
  const existingGap =
    leftNeighbor.min[axis] - secondLeftNeighbor.max[axis]
  const targetMovingMin = leftNeighbor.max[axis] + existingGap
  const delta = targetMovingMin - movingBounds.min[axis]
  const currentGap = movingBounds.min[axis] - leftNeighbor.max[axis]
  const positionDelta = Math.abs(delta)
  const gapDelta = Math.abs(currentGap - existingGap)
  const latched = snapMatchesActive(activeSnap, {
    type: 'equalGap',
    axis,
    mode: 'continuationEnd',
    leftObjectId: secondLeftNeighbor.objectId,
    rightObjectId: leftNeighbor.objectId,
  })
  const threshold = latched ? releaseThresholdMm : thresholdMm

  if (positionDelta > threshold) {
    return null
  }

  return {
    type: 'equalGap',
    axis,
    mode: 'continuationEnd',
    delta,
    distance: Math.min(gapDelta, positionDelta),
    targetGap: existingGap,
    leftObjectId: secondLeftNeighbor.objectId,
    rightObjectId: leftNeighbor.objectId,
    referenceObjectIds: [secondLeftNeighbor.objectId, leftNeighbor.objectId],
    currentGaps: { left: currentGap, right: null },
    label: `Equal spacing: ${formatGapMm(existingGap)} mm`,
  }
}

function buildContinuationStartCandidate({
  movingBounds,
  rightNeighbor,
  secondRightNeighbor,
  axis,
  thresholdMm,
  releaseThresholdMm,
  activeSnap,
}) {
  const existingGap =
    secondRightNeighbor.min[axis] - rightNeighbor.max[axis]
  const targetMovingMax = rightNeighbor.min[axis] - existingGap
  const targetMovingMin = targetMovingMax - (movingBounds.max[axis] - movingBounds.min[axis])
  const delta = targetMovingMin - movingBounds.min[axis]
  const currentGap = rightNeighbor.min[axis] - movingBounds.max[axis]
  const positionDelta = Math.abs(delta)
  const gapDelta = Math.abs(currentGap - existingGap)
  const latched = snapMatchesActive(activeSnap, {
    type: 'equalGap',
    axis,
    mode: 'continuationStart',
    leftObjectId: rightNeighbor.objectId,
    rightObjectId: secondRightNeighbor.objectId,
  })
  const threshold = latched ? releaseThresholdMm : thresholdMm

  if (positionDelta > threshold) {
    return null
  }

  return {
    type: 'equalGap',
    axis,
    mode: 'continuationStart',
    delta,
    distance: Math.min(gapDelta, positionDelta),
    targetGap: existingGap,
    leftObjectId: rightNeighbor.objectId,
    rightObjectId: secondRightNeighbor.objectId,
    referenceObjectIds: [rightNeighbor.objectId, secondRightNeighbor.objectId],
    currentGaps: { left: null, right: currentGap },
    label: `Equal spacing: ${formatGapMm(existingGap)} mm`,
  }
}

/**
 * Equal edge-gap snap between neighbors or continuation after/before two objects.
 * Requires at least two other objects in the scene.
 */
export function findEqualGapSnap({
  movingBounds,
  otherBoundsList,
  axes = ['x', 'z'],
  thresholdMm = EQUAL_GAP_SNAP_THRESHOLD_MM,
  releaseThresholdMm = EQUAL_GAP_RELEASE_THRESHOLD_MM,
  activeSnap = null,
}) {
  if (!movingBounds || !otherBoundsList?.length || otherBoundsList.length < 2) {
    return null
  }

  /** @type {EqualGapSnapCandidate[]} */
  const candidates = []

  for (const axis of axes) {
    const leftNeighbor = findNearestLeftNeighbor(movingBounds, otherBoundsList, axis)
    const rightNeighbor = findNearestRightNeighbor(movingBounds, otherBoundsList, axis)

    if (leftNeighbor && rightNeighbor) {
      const middle = buildMiddleEqualGapCandidate({
        movingBounds,
        leftNeighbor,
        rightNeighbor,
        axis,
        thresholdMm,
        releaseThresholdMm,
        activeSnap,
      })
      if (middle) {
        candidates.push(middle)
      }
    }

    if (leftNeighbor && !rightNeighbor) {
      const secondLeft = findSecondLeftNeighbor(
        movingBounds,
        leftNeighbor,
        otherBoundsList,
        axis,
      )
      if (secondLeft) {
        const continuationEnd = buildContinuationEndCandidate({
          movingBounds,
          leftNeighbor,
          secondLeftNeighbor: secondLeft,
          axis,
          thresholdMm,
          releaseThresholdMm,
          activeSnap,
        })
        if (continuationEnd) {
          candidates.push(continuationEnd)
        }
      }
    }

    if (rightNeighbor && !leftNeighbor) {
      const secondRight = findSecondRightNeighbor(
        movingBounds,
        rightNeighbor,
        otherBoundsList,
        axis,
      )
      if (secondRight) {
        const continuationStart = buildContinuationStartCandidate({
          movingBounds,
          rightNeighbor,
          secondRightNeighbor: secondRight,
          axis,
          thresholdMm,
          releaseThresholdMm,
          activeSnap,
        })
        if (continuationStart) {
          candidates.push(continuationStart)
        }
      }
    }
  }

  if (candidates.length === 0) {
    return null
  }

  if (
    activeSnap?.type === 'equalGap' &&
    candidates.some((candidate) => snapMatchesActive(activeSnap, candidate))
  ) {
    return candidates.find((candidate) => snapMatchesActive(activeSnap, candidate)) ?? null
  }

  candidates.sort((a, b) => a.distance - b.distance)
  return candidates[0]
}

/**
 * Find nearest alignment snap for the moving object's bounds against others.
 */
export function findAlignmentSnap({
  movingBounds,
  otherBoundsList,
  axes = ['x', 'y', 'z'],
  thresholdMm = ALIGNMENT_SNAP_THRESHOLD_MM,
  activeSnap = null,
  hysteresisMm = ALIGNMENT_SNAP_HYSTERESIS_MM,
}) {
  if (!movingBounds || !otherBoundsList?.length) {
    return null
  }

  let best = null

  for (const other of otherBoundsList) {
    for (const axis of axes) {
      const pairs = [
        {
          feature: 'center',
          moving: movingBounds.center[axis],
          target: other.center[axis],
        },
        {
          feature: 'min',
          moving: movingBounds.min[axis],
          target: other.min[axis],
        },
        {
          feature: 'max',
          moving: movingBounds.max[axis],
          target: other.max[axis],
        },
      ]

      for (const pair of pairs) {
        const distance = Math.abs(pair.moving - pair.target)
        const latched =
          activeSnap?.type === 'alignment' &&
          activeSnap.axis === axis &&
          activeSnap.feature === pair.feature &&
          activeSnap.otherObjectId === other.objectId
        const releaseThreshold = latched
          ? thresholdMm + hysteresisMm
          : thresholdMm

        if (distance > releaseThreshold) {
          continue
        }

        if (!best || distance < best.distance) {
          best = {
            type: 'alignment',
            axis,
            feature: pair.feature,
            target: pair.target,
            otherObjectId: other.objectId,
            distance,
            delta: pair.target - pair.moving,
            label: `${axis.toUpperCase()} ${featureLabel(pair.feature).toLowerCase()}`,
          }
        }
      }
    }
  }

  return best
}

/**
 * Combined drag snap with predictable priority:
 * 1. equal spacing between two neighbors
 * 2. equal continuation after/before two objects
 * 3. center/min/max alignment
 */
export function findBestDragSnap({
  movingBounds,
  otherBoundsList,
  axes = ['x', 'z'],
  activeSnap = null,
}) {
  if (!movingBounds || !otherBoundsList?.length) {
    logSnapCandidateChange(null)
    return null
  }

  let candidate = null

  if (otherBoundsList.length >= 2) {
    candidate = findEqualGapSnap({
      movingBounds,
      otherBoundsList,
      axes,
      activeSnap: activeSnap?.type === 'equalGap' ? activeSnap : null,
    })
  }

  if (!candidate) {
    candidate = findAlignmentSnap({
      movingBounds,
      otherBoundsList,
      axes,
      activeSnap: activeSnap?.type === 'alignment' ? activeSnap : null,
    })
  } else if (
    activeSnap?.type === 'equalGap' &&
    !snapMatchesActive(activeSnap, candidate)
  ) {
    const latched = findEqualGapSnap({
      movingBounds,
      otherBoundsList,
      axes,
      activeSnap,
    })
    if (latched) {
      candidate = latched
    }
  } else if (
    activeSnap?.type === 'alignment' &&
    !candidate
  ) {
    candidate = findAlignmentSnap({
      movingBounds,
      otherBoundsList,
      axes,
      activeSnap,
    })
  }

  if (candidate) {
    candidate.movingObjectId = movingBounds.objectId
  }

  logSnapCandidateChange(candidate)
  return candidate
}

/** @type {null | Array<{ axis: string, label: string, start: number[], end: number[], type?: string }>} */
let liveGuides = null

/** @type {Set<() => void>} */
const listeners = new Set()

export function setLiveAlignmentGuides(guides) {
  liveGuides = guides
  for (const listener of listeners) {
    listener()
  }
}

export function getLiveAlignmentGuides() {
  return liveGuides
}

export function clearLiveAlignmentGuides() {
  if (!liveGuides) {
    return
  }
  liveGuides = null
  lastLoggedSnapCandidate = null
  for (const listener of listeners) {
    listener()
  }
}

export function onLiveAlignmentGuidesChange(listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function guideDepthSpan(boundsList, axis) {
  const pad = 4
  if (axis === 'x') {
    const z0 = Math.min(...boundsList.map((bounds) => bounds.min.z)) - pad
    const z1 = Math.max(...boundsList.map((bounds) => bounds.max.z)) + pad
    const y = boundsList.reduce((sum, bounds) => sum + bounds.center.y, 0) / boundsList.length
    return { a: z0, b: z1, cross: y, depthAxis: 'z' }
  }
  if (axis === 'z') {
    const x0 = Math.min(...boundsList.map((bounds) => bounds.min.x)) - pad
    const x1 = Math.max(...boundsList.map((bounds) => bounds.max.x)) + pad
    const y = boundsList.reduce((sum, bounds) => sum + bounds.center.y, 0) / boundsList.length
    return { a: x0, b: x1, cross: y, depthAxis: 'x' }
  }
  const x0 = Math.min(...boundsList.map((bounds) => bounds.min.x)) - pad
  const x1 = Math.max(...boundsList.map((bounds) => bounds.max.x)) + pad
  const z = boundsList.reduce((sum, bounds) => sum + bounds.center.z, 0) / boundsList.length
  return { a: x0, b: x1, cross: z, depthAxis: 'x' }
}

function buildGapGuideSegment(leftValue, rightValue, axis, label, boundsList) {
  const span = guideDepthSpan(boundsList, axis)
  if (axis === 'x') {
    return {
      type: 'gap',
      axis,
      label,
      start: [leftValue, span.cross, span.a],
      end: [rightValue, span.cross, span.a],
    }
  }
  if (axis === 'z') {
    return {
      type: 'gap',
      axis,
      label,
      start: [span.a, span.cross, leftValue],
      end: [span.a, span.cross, rightValue],
    }
  }
  return {
    type: 'gap',
    axis,
    label,
    start: [span.a, leftValue, span.cross],
    end: [span.a, rightValue, span.cross],
  }
}

export function buildEqualGapGuides({
  movingBounds,
  leftBounds = null,
  rightBounds = null,
  snap,
}) {
  if (!movingBounds || !snap || snap.type !== 'equalGap') {
    return null
  }

  const guides = []
  const axis = snap.axis
  const gapLabel = `${formatGapMm(snap.targetGap)} mm`
  const snappedMoving = {
    ...movingBounds,
    min: { ...movingBounds.min, [axis]: movingBounds.min[axis] + snap.delta },
    max: { ...movingBounds.max, [axis]: movingBounds.max[axis] + snap.delta },
    center: { ...movingBounds.center, [axis]: movingBounds.center[axis] + snap.delta },
  }

  if (snap.mode === 'middle' && leftBounds && rightBounds) {
    guides.push(
      buildGapGuideSegment(
        leftBounds.max[axis],
        snappedMoving.min[axis],
        axis,
        gapLabel,
        [leftBounds, snappedMoving],
      ),
      buildGapGuideSegment(
        snappedMoving.max[axis],
        rightBounds.min[axis],
        axis,
        gapLabel,
        [snappedMoving, rightBounds],
      ),
      {
        type: 'summary',
        axis,
        label: snap.label,
        start: [leftBounds.center.x, leftBounds.center.y, leftBounds.center.z],
        end: [rightBounds.center.x, rightBounds.center.y, rightBounds.center.z],
      },
    )
    return guides
  }

  if (snap.mode === 'continuationEnd' && leftBounds && rightBounds) {
    guides.push(
      buildGapGuideSegment(
        leftBounds.max[axis],
        rightBounds.min[axis],
        axis,
        gapLabel,
        [leftBounds, rightBounds],
      ),
      buildGapGuideSegment(
        rightBounds.max[axis],
        snappedMoving.min[axis],
        axis,
        gapLabel,
        [rightBounds, snappedMoving],
      ),
      {
        type: 'summary',
        axis,
        label: snap.label,
        start: [leftBounds.center.x, leftBounds.center.y, leftBounds.center.z],
        end: [snappedMoving.center.x, snappedMoving.center.y, snappedMoving.center.z],
      },
    )
    return guides
  }

  if (snap.mode === 'continuationStart' && leftBounds && rightBounds) {
    guides.push(
      buildGapGuideSegment(
        snappedMoving.max[axis],
        leftBounds.min[axis],
        axis,
        gapLabel,
        [snappedMoving, leftBounds],
      ),
      buildGapGuideSegment(
        leftBounds.max[axis],
        rightBounds.min[axis],
        axis,
        gapLabel,
        [leftBounds, rightBounds],
      ),
      {
        type: 'summary',
        axis,
        label: snap.label,
        start: [snappedMoving.center.x, snappedMoving.center.y, snappedMoving.center.z],
        end: [rightBounds.center.x, rightBounds.center.y, rightBounds.center.z],
      },
    )
    return guides
  }

  return null
}

/**
 * Build a simple guide segment for the snapped axis through both centers.
 */
export function buildSnapGuide(movingBounds, otherBounds, snap) {
  if (!movingBounds || !otherBounds || !snap) {
    return null
  }

  if (snap.type === 'equalGap') {
    const leftBounds =
      snap.leftObjectId === otherBounds.objectId
        ? otherBounds
        : snap.rightObjectId === otherBounds.objectId
          ? otherBounds
          : null
    return buildEqualGapGuides({
      movingBounds,
      leftBounds,
      rightBounds: leftBounds,
      snap,
    })
  }

  const axis = snap.axis
  const shared = snap.target
  const pad = 4

  if (axis === 'x') {
    const z0 = Math.min(movingBounds.min.z, otherBounds.min.z) - pad
    const z1 = Math.max(movingBounds.max.z, otherBounds.max.z) + pad
    const y = (movingBounds.center.y + otherBounds.center.y) / 2
    return {
      axis: 'x',
      label: snap.label,
      start: [shared, y, z0],
      end: [shared, y, z1],
    }
  }

  if (axis === 'y') {
    const x0 = Math.min(movingBounds.min.x, otherBounds.min.x) - pad
    const x1 = Math.max(movingBounds.max.x, otherBounds.max.x) + pad
    const z = (movingBounds.center.z + otherBounds.center.z) / 2
    return {
      axis: 'y',
      label: snap.label,
      start: [x0, shared, z],
      end: [x1, shared, z],
    }
  }

  const x0 = Math.min(movingBounds.min.x, otherBounds.min.x) - pad
  const x1 = Math.max(movingBounds.max.x, otherBounds.max.x) + pad
  const y = (movingBounds.center.y + otherBounds.center.y) / 2
  return {
    axis: 'z',
    label: snap.label,
    start: [x0, y, shared],
    end: [x1, y, shared],
  }
}

export function buildDragSnapGuides({
  movingBounds,
  otherBoundsList,
  snap,
}) {
  if (!movingBounds || !snap) {
    return null
  }

  if (snap.type === 'equalGap') {
    const leftBounds = otherBoundsList.find(
      (bounds) => bounds.objectId === snap.leftObjectId,
    )
    const rightBounds = otherBoundsList.find(
      (bounds) => bounds.objectId === snap.rightObjectId,
    )

    if (snap.mode === 'middle') {
      return buildEqualGapGuides({
        movingBounds,
        leftBounds,
        rightBounds,
        snap,
      })
    }

    if (snap.mode === 'continuationEnd') {
      return buildEqualGapGuides({
        movingBounds,
        leftBounds: otherBoundsList.find(
          (bounds) => bounds.objectId === snap.leftObjectId,
        ),
        rightBounds: otherBoundsList.find(
          (bounds) => bounds.objectId === snap.rightObjectId,
        ),
        snap,
      })
    }

    if (snap.mode === 'continuationStart') {
      return buildEqualGapGuides({
        movingBounds,
        leftBounds: otherBoundsList.find(
          (bounds) => bounds.objectId === snap.leftObjectId,
        ),
        rightBounds: otherBoundsList.find(
          (bounds) => bounds.objectId === snap.rightObjectId,
        ),
        snap,
      })
    }
  }

  const other = otherBoundsList.find(
    (bounds) => bounds.objectId === snap.otherObjectId,
  )
  const guide = buildSnapGuide(movingBounds, other, snap)
  return guide ? [guide] : null
}
