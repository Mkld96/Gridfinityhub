/** @type {null | {
 *   pointerId: number,
 *   timestamp: number,
 *   requestedSelectedObjectId: string | null,
 *   requestedSelectedObjectIds: string[] | null,
 * }} */
let pendingSelectionAttempt = null

/** @type {null | object} */
let lastPointerDownDiagnostic = null

export function beginSelectionAttempt({
  pointerId,
  requestedSelectedObjectId = null,
  requestedSelectedObjectIds = null,
}) {
  pendingSelectionAttempt = {
    pointerId,
    timestamp: performance.now(),
    requestedSelectedObjectId,
    requestedSelectedObjectIds,
  }
}

export function clearSelectionAttempt() {
  pendingSelectionAttempt = null
}

export function getPendingSelectionAttempt() {
  return pendingSelectionAttempt
}

export function recordPointerDownDiagnostic(record) {
  lastPointerDownDiagnostic = record
  if (!import.meta.env?.DEV) {
    return
  }

  console.groupCollapsed('[workspace-selection] pointerdown')
  console.info(record)
  console.groupEnd()
}

export function logSelectionCommit({
  selectedObjectIdCommitted,
  selectedObjectIdsCommitted,
}) {
  if (!pendingSelectionAttempt || !import.meta.env?.DEV) {
    return
  }

  console.groupCollapsed('[workspace-selection] render-commit')
  console.info({
    ...lastPointerDownDiagnostic,
    selectedObjectIdCommitted,
    selectedObjectIdsCommitted,
    commitMatchesRequest:
      pendingSelectionAttempt.requestedSelectedObjectId == null
        ? selectedObjectIdCommitted == null
        : selectedObjectIdCommitted === pendingSelectionAttempt.requestedSelectedObjectId,
  })
  console.groupEnd()

  pendingSelectionAttempt = null
}

export function logSelectionMutation({
  source,
  previousSelectedObjectId,
  nextSelectedObjectId,
  previousSelectedObjectIds,
  nextSelectedObjectIds,
  objectId = null,
  toggle = false,
}) {
  if (!import.meta.env?.DEV) {
    return
  }

  console.info('[workspace-selection] mutation', {
    source,
    objectId,
    toggle,
    previousSelectedObjectId,
    nextSelectedObjectId,
    previousSelectedObjectIds,
    nextSelectedObjectIds,
  })
}

import { pointerRoutingRef } from './pointerRoutingState.js'

export function shouldSuppressBackgroundSelection(pointerId) {
  const routing = pointerRoutingRef.current
  if (!routing || routing.pointerId !== pointerId) {
    return false
  }
  return routing.owner === 'guide' || routing.owner === 'gizmo'
}
