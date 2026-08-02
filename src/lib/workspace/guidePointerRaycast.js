import * as THREE from 'three'
import { isTransformDragging } from './editorInteraction.js'
import { getActiveSelectedObjectId } from './transformControlsRegistry.js'
import { getPointerRouting } from './pointerRoutingState.js'
import {
  getGizmoRaycastHit,
  isGizmoAxisPickerHit,
} from './gizmoPickerDetection.js'
import {
  isPointerInGizmoScreenShield,
  lastPointerClientRef,
} from './gizmoScreenHitAreas.js'

function shouldSuppressGuideForGizmoShield() {
  const { clientX, clientY } = lastPointerClientRef.current
  return isPointerInGizmoScreenShield(clientX, clientY, getActiveSelectedObjectId())
}

/**
 * Guide mesh raycast for R3F — only the centrally routed guide may intersect.
 */
export function raycastGuideMesh(object, objectId, raycaster, intersects) {
  if (isTransformDragging()) {
    return
  }

  const routing = getPointerRouting()
  if (routing?.owner === 'gizmo') {
    return
  }

  const isRoutedGuide =
    routing?.owner === 'guide' && routing.guideObjectId === objectId

  if (!isRoutedGuide) {
    if (shouldSuppressGuideForGizmoShield()) {
      return
    }
    if (routing?.owner === 'guide' && routing.guideObjectId !== objectId) {
      return
    }
    if (isGizmoAxisPickerHit(raycaster)) {
      return
    }
  }

  const guideIntersects = []

  if (object.isLineSegments) {
    THREE.LineSegments.prototype.raycast.call(object, raycaster, guideIntersects)
  } else {
    THREE.Mesh.prototype.raycast.call(object, raycaster, guideIntersects)
  }

  if (guideIntersects.length === 0) {
    return
  }

  guideIntersects.sort((a, b) => a.distance - b.distance)
  for (const hit of guideIntersects) {
    intersects.push(hit)
  }
}

export function shouldIgnoreGuideSelection(pointerId) {
  if (isTransformDragging()) {
    return true
  }

  const routing = getPointerRouting(pointerId)
  if (routing?.owner === 'gizmo') {
    return true
  }

  if (routing?.owner === 'guide') {
    return false
  }

  return shouldSuppressGuideForGizmoShield()
}

export {
  getGizmoRaycastHit,
  isGizmoAxisPickerHit,
  logPointerRoutingDiagnostics,
} from './gizmoPickerDetection.js'
