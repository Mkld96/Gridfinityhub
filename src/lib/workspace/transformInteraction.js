import {
  isTransformDragging,
  setTransformDragging,
} from './editorInteraction.js'
import {
  isGizmoPointerActive,
  setGizmoPointerActive,
} from './transformControlsRegistry.js'
import { clearPointerRouting } from './pointerRoutingState.js'
import { clearLastPointerClient } from './gizmoScreenHitAreas.js'
import { invalidateGizmoInteractionData } from './transformControlsRegistry.js'

/** @type {import('three').EventDispatcher | null} */
let registeredOrbitControls = null

/** @type {number | null} */
let activePointerId = null

let lastResetReason = null
let lastResetAt = 0

export function registerOrbitControls(controls) {
  registeredOrbitControls = controls ?? null
}

export function getRegisteredOrbitControls() {
  return registeredOrbitControls
}

export function setActivePointerId(pointerId) {
  activePointerId = pointerId ?? null
}

export function getActivePointerId() {
  return activePointerId
}

export function getTransformInteractionSnapshot() {
  return {
    isTransformDragging: isTransformDragging(),
    gizmoPointerActive: isGizmoPointerActive(),
    activePointerId,
    orbitControlsEnabled: registeredOrbitControls?.enabled ?? null,
    lastResetReason,
    lastResetAt,
  }
}

/**
 * Clears stuck gizmo / orbit interaction state.
 * Safe to call when already idle.
 */
export function resetTransformInteraction({
  controls = registeredOrbitControls,
  reason = 'unknown',
  forceOrbitEnabled = true,
} = {}) {
  const wasDragging = isTransformDragging()
  const wasGizmoPointer = isGizmoPointerActive()

  setTransformDragging(false)
  setGizmoPointerActive(false)
  activePointerId = null
  clearPointerRouting(reason)
  clearLastPointerClient()
  invalidateGizmoInteractionData()

  if (forceOrbitEnabled && controls) {
    controls.enabled = true
  }

  lastResetReason = reason
  lastResetAt = performance.now()

  if (
    import.meta.env?.DEV &&
    import.meta.env?.VITE_GRIDFINITY_PERF_VERBOSE === '1' &&
    (wasDragging || wasGizmoPointer)
  ) {
    console.info('[transform-interaction] reset', {
      reason,
      wasDragging,
      wasGizmoPointer,
      orbitEnabled: controls?.enabled ?? null,
    })
  }
}

export function releaseCanvasPointerCapture(canvas, pointerId = activePointerId) {
  if (!canvas || pointerId == null) {
    return
  }
  try {
    if (canvas.hasPointerCapture?.(pointerId)) {
      canvas.releasePointerCapture(pointerId)
    }
  } catch {
    // Pointer may already be released.
  }
}
