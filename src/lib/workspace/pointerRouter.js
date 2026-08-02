import { isTransformDragging } from './editorInteraction.js'
import { getLiveAlignmentGuides } from '../cutoutObjects/alignmentSnap.js'
import { raycastAllGuideMeshes, raycastNearestGuideMesh } from './guideMeshRegistry.js'
import { clearPointerRouting, pointerRoutingRef } from './pointerRoutingState.js'
import {
  beginSelectionAttempt,
  recordPointerDownDiagnostic,
} from './selectionDiagnostics.js'
import {
  collectGizmoPickerDiagnostics,
  getGizmoRaycastHit,
  isTransformControlsPickerAxis,
  logPointerRoutingDiagnostics,
  refreshTransformControlsAxis,
} from './gizmoPickerDetection.js'
import {
  gizmoScreenHitAreasRef,
  hitTestGizmoScreenZone,
  setLastPointerClient,
  updateGizmoScreenHitAreas,
} from './gizmoScreenHitAreas.js'
import {
  findObjectIdForGroup,
  getObjectGroup,
} from './objectGroupRegistry.js'
import {
  getActiveSelectedObjectId,
  getActiveTransformControls,
  getTransformControlsIdentitySnapshot,
  isGizmoRoutingReady,
} from './transformControlsRegistry.js'
import { setActivePointerId } from './transformInteraction.js'

export { clearPointerRouting, getPointerRouting, pointerRoutingRef } from './pointerRoutingState.js'

function assignGizmoOwnership(pointerId, gizmoAxis) {
  pointerRoutingRef.current = {
    pointerId,
    owner: 'gizmo',
    gizmoAxis,
    guideObjectId: null,
  }
  setActivePointerId(pointerId)
}

function buildGuideDiagnostics(raycaster) {
  const { hits } = raycastAllGuideMeshes(raycaster)
  const nearest = hits[0] ?? null
  return {
    guideHitCount: hits.length,
    guideIntersectionCount: hits.length,
    nearestGuideObjectId: nearest?.objectId ?? null,
    nearestGuideDistance: nearest?.distance ?? null,
  }
}

/**
 * Authoritative pointer-down routing. Runs in canvas capture phase before R3F.
 *
 * Priority:
 * 1. screen-space gizmo zone
 * 2. TransformControls.axis / picker raycast
 * 3. guide raycast
 * 4. background
 */
export function resolvePointerOwnership({
  pointerId,
  raycaster,
  selectedObjectId = null,
  selectedObjectIds = [],
  onSelectObject,
  resolveCutoutObject = null,
  nativeClientX = null,
  nativeClientY = null,
  calculatedNdc = null,
  canvas = null,
  camera = null,
  controls = getActiveTransformControls(),
  toggleSelection = false,
}) {
  const selectedObjectIdBefore = selectedObjectId
  const selectedObjectIdsBefore = selectedObjectIds
  const axisBeforePointerDown = controls?.axis ?? null
  const snapActive = Boolean(getLiveAlignmentGuides()?.length)
  const transformDragging = isTransformDragging()
  const selectionCallbackExists = typeof onSelectObject === 'function'
  let selectionCallbackInvoked = false
  let requestedSelectedObjectId = selectedObjectIdBefore
  let requestedSelectedObjectIds = selectedObjectIdsBefore
  let selectedObjectIdImmediatelyAfterCallback = selectedObjectIdBefore

  setLastPointerClient({
    clientX: nativeClientX,
    clientY: nativeClientY,
    pointerId,
  })

  if (camera && canvas) {
    updateGizmoScreenHitAreas({
      camera,
      canvas,
      controls,
      selectedObjectId: selectedObjectIdBefore,
    })
  }

  let screenZoneHit = hitTestGizmoScreenZone(
    nativeClientX,
    nativeClientY,
    selectedObjectIdBefore,
  )
  if (screenZoneHit.stale && camera && canvas) {
    updateGizmoScreenHitAreas({
      camera,
      canvas,
      controls,
      selectedObjectId: selectedObjectIdBefore,
    })
    screenZoneHit = hitTestGizmoScreenZone(
      nativeClientX,
      nativeClientY,
      selectedObjectIdBefore,
    )
  }

  const identity = getTransformControlsIdentitySnapshot(selectedObjectIdBefore)
  const transformTargetObjectId =
    findObjectIdForGroup(controls?.object) ?? getActiveSelectedObjectId()

  const guideDiagnostics = buildGuideDiagnostics(raycaster)
  const pickerDiagnostics = collectGizmoPickerDiagnostics(raycaster, controls)

  const baseLog = {
    nativePointerId: pointerId,
    nativeClientX,
    nativeClientY,
    calculatedNdc,
    selectedObjectId: selectedObjectIdBefore,
    gizmoHitDataObjectId: gizmoScreenHitAreasRef.current?.selectedObjectId ?? null,
    transformTargetObjectId,
    guideHitObjectId: guideDiagnostics.nearestGuideObjectId,
    gizmoRoutingReady: isGizmoRoutingReady(),
    ...identity,
    resolvedPlacementGroupObjectId: getObjectGroup(selectedObjectIdBefore)?.uuid ?? null,
    currentHitRegionOwnerObjectId: gizmoScreenHitAreasRef.current?.selectedObjectId ?? null,
    transformControlsExists: Boolean(controls),
    transformControlsVisible: controls?._root?.visible ?? controls?.visible ?? null,
    transformControlsMode: controls?.mode ?? null,
    transformControlsAxisBeforePointerDown: axisBeforePointerDown,
    gizmoScreenZoneHit: screenZoneHit.hit,
    gizmoScreenZoneAxis: screenZoneHit.axis,
    gizmoScreenZoneStale: screenZoneHit.stale,
    gizmoScreenRegionCount: gizmoScreenHitAreasRef.current?.regions?.length ?? 0,
    ...pickerDiagnostics,
    ...guideDiagnostics,
    selectedObjectIdBefore,
    snapActive,
    isTransformDragging: transformDragging,
  }

  const guideHitPreview = raycastNearestGuideMesh(raycaster)

  function resolveGuideObject(objectId) {
    return objectId ? resolveCutoutObject?.(objectId) ?? null : null
  }

  function finalizePointerDownDiagnostic(chosenOwner, extra = {}) {
    const guideObjectId =
      extra.nearestGuideObjectId ?? guideDiagnostics.nearestGuideObjectId
    const resolvedObject = resolveGuideObject(guideObjectId)

    recordPointerDownDiagnostic({
      pointerId,
      gizmoHit: extra.gizmoHit ?? false,
      guideHitCount: guideDiagnostics.guideHitCount,
      nearestGuideObjectId: guideObjectId,
      chosenOwner,
      selectionCallbackExists,
      selectionCallbackInvoked,
      selectionModifiers: { toggle: toggleSelection },
      selectedObjectIdBefore,
      requestedSelectedObjectId,
      selectedObjectIdImmediatelyAfterCallback,
      selectedObjectIdsBefore,
      requestedSelectedObjectIds,
      snapActive,
      isTransformDragging: transformDragging,
      objectExists: resolvedObject != null,
      objectEnabled: resolvedObject?.enabled !== false,
      objectVisible: resolvedObject?.visible !== false,
      objectName: resolvedObject?.name ?? null,
      ...extra,
    })
    logPointerRoutingDiagnostics({
      ...baseLog,
      ...extra,
      chosenOwner,
      selectionCallbackInvoked,
      requestedSelectedObjectId,
    })
  }

  function invokeSelection(objectId, options = {}) {
    if (!selectionCallbackExists) {
      return
    }
    selectionCallbackInvoked = true
    requestedSelectedObjectId = objectId
    onSelectObject(objectId, options)
    selectedObjectIdImmediatelyAfterCallback = objectId
    if (objectId == null) {
      requestedSelectedObjectIds = toggleSelection ? selectedObjectIdsBefore : []
    } else if (options.toggle) {
      requestedSelectedObjectIds = null
    } else {
      requestedSelectedObjectIds = [objectId]
    }
    beginSelectionAttempt({
      pointerId,
      requestedSelectedObjectId: objectId,
      requestedSelectedObjectIds: requestedSelectedObjectIds,
    })
  }

  if (transformDragging) {
    pointerRoutingRef.current = {
      pointerId,
      owner: 'background',
      gizmoAxis: null,
      guideObjectId: null,
    }
    const result = {
      owner: 'background',
      gizmoAxis: null,
      guideObjectId: null,
      selectedObjectIdAfter: selectedObjectIdBefore,
    }
    finalizePointerDownDiagnostic(result.owner, {
      gizmoHit: false,
      gizmoPickerHit: false,
      gizmoAxis: null,
      selectionAfter: result.selectedObjectIdAfter,
    })
    return result
  }

  if (screenZoneHit.hit) {
    const targetMatchesSelection =
      !selectedObjectIdBefore ||
      !transformTargetObjectId ||
      transformTargetObjectId === selectedObjectIdBefore

    if (targetMatchesSelection) {
      if (controls?.enabled && controls.object != null && calculatedNdc) {
        refreshTransformControlsAxis(controls, {
          ...calculatedNdc,
          button: 0,
        })
        if (!isTransformControlsPickerAxis(controls.axis)) {
          controls.axis = screenZoneHit.axis
        }
      }

      assignGizmoOwnership(pointerId, screenZoneHit.axis)
      const result = {
        owner: 'gizmo',
        gizmoAxis: screenZoneHit.axis,
        guideObjectId: null,
        selectedObjectIdAfter: selectedObjectIdBefore,
        gizmoSource: 'screenZone',
      }
      finalizePointerDownDiagnostic('gizmo', {
        gizmoHit: true,
        gizmoPickerHit: true,
        gizmoAxis: screenZoneHit.axis,
        gizmoSource: 'screenZone',
        selectionAfter: selectedObjectIdBefore,
      })
      return result
    }
  }

  let gizmoAxis = null
  let gizmoSource = null

  if (controls?.enabled && controls.object != null && calculatedNdc) {
    const refreshedAxis = refreshTransformControlsAxis(controls, {
      ...calculatedNdc,
      button: 0,
    })
    if (isTransformControlsPickerAxis(refreshedAxis)) {
      gizmoAxis = refreshedAxis
      gizmoSource = 'transformControls.axis'
    }
  }

  let pickerHit = null
  if (!gizmoAxis) {
    pickerHit = getGizmoRaycastHit(raycaster, controls)
    if (pickerHit) {
      gizmoAxis = pickerHit.axis
      gizmoSource = 'pickerRaycast'
    }
  }

  if (gizmoAxis) {
    const targetMatchesSelection =
      !selectedObjectIdBefore ||
      !transformTargetObjectId ||
      transformTargetObjectId === selectedObjectIdBefore

    if (!targetMatchesSelection) {
      gizmoAxis = null
      gizmoSource = null
    }
  }

  if (gizmoAxis) {
    assignGizmoOwnership(pointerId, gizmoAxis)
    const result = {
      owner: 'gizmo',
      gizmoAxis,
      guideObjectId: null,
      selectedObjectIdAfter: selectedObjectIdBefore,
      gizmoSource,
    }
    finalizePointerDownDiagnostic('gizmo', {
      gizmoHit: true,
      transformControlsAxisAfterHover: controls?.axis ?? null,
      gizmoPickerHit: true,
      gizmoAxis,
      gizmoSource,
      selectionAfter: selectedObjectIdBefore,
    })
    return result
  }

  if (guideHitPreview && resolveGuideObject(guideHitPreview.objectId)) {
    pointerRoutingRef.current = {
      pointerId,
      owner: 'guide',
      gizmoAxis: null,
      guideObjectId: guideHitPreview.objectId,
    }

    invokeSelection(guideHitPreview.objectId, {
      toggle: toggleSelection,
      source: 'workspace-guide',
    })

    const result = {
      owner: 'guide',
      gizmoAxis: null,
      guideObjectId: guideHitPreview.objectId,
      selectedObjectIdAfter: requestedSelectedObjectId,
    }
    finalizePointerDownDiagnostic('guide', {
      gizmoHit: false,
      transformControlsAxisAfterHover: controls?.axis ?? null,
      gizmoPickerHit: false,
      gizmoAxis: null,
      nearestGuideObjectId: guideHitPreview.objectId,
      selectionAfter: result.selectedObjectIdAfter,
    })
    return result
  }

  pointerRoutingRef.current = {
    pointerId,
    owner: 'background',
    gizmoAxis: null,
    guideObjectId: null,
  }

  if (!toggleSelection) {
    invokeSelection(null, { source: 'background-click' })
  }

  const result = {
    owner: 'background',
    gizmoAxis: null,
    guideObjectId: null,
    selectedObjectIdAfter: toggleSelection ? selectedObjectIdBefore : null,
  }
  finalizePointerDownDiagnostic('background', {
    gizmoHit: false,
    transformControlsAxisAfterHover: controls?.axis ?? null,
    gizmoPickerHit: false,
    gizmoAxis: null,
    selectionAfter: result.selectedObjectIdAfter,
  })
  return result
}

export function routePointerDown(args) {
  return resolvePointerOwnership(args)
}
