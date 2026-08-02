import {
  getActiveTransformControls,
  isGizmoPointerActive,
  resolveTransformControlsGizmo,
} from './transformControlsRegistry.js'

/** Axes TransformControls uses for picker hover / drag. */
export const TRANSFORM_CONTROLS_PICKER_AXES = new Set([
  'X',
  'Y',
  'Z',
  'XY',
  'XZ',
  'YZ',
  'XYZ',
  'E',
  'XYZE',
])

export function isTransformControlsPickerAxis(axis) {
  return axis != null && TRANSFORM_CONTROLS_PICKER_AXES.has(axis)
}

/**
 * Match TransformControls#getPointer() NDC conversion for the active canvas.
 *
 * @param {PointerEvent} event
 * @param {HTMLElement} canvas
 */
export function pointerEventToNdc(event, canvas) {
  const rect = canvas.getBoundingClientRect()
  const controls = getActiveTransformControls()
  const viewport = controls?.viewport ?? null

  let originX = 0
  let originY = 0
  let regionWidth = rect.width
  let regionHeight = rect.height

  if (viewport != null) {
    originX = viewport.x
    originY = rect.height - viewport.y - viewport.w
    regionWidth = viewport.z
    regionHeight = viewport.w
  }

  return {
    x: ((event.clientX - rect.left - originX) / regionWidth) * 2 - 1,
    y: -((event.clientY - rect.top - originY) / regionHeight) * 2 + 1,
    button: event.button,
  }
}

/**
 * Refresh TransformControls.axis for the current pointer position.
 * Uses the same API TransformControls calls on pointerdown before pointerDown().
 *
 * @returns {string | null}
 */
export function refreshTransformControlsAxis(controls, pointer) {
  if (!controls?.enabled || controls.object == null || controls.dragging) {
    return controls?.axis ?? null
  }

  controls.pointerHover(pointer)
  return controls.axis ?? null
}

/**
 * Mirror TransformControls intersectObjectWithRay() — first visible picker hit.
 *
 * @returns {{ distance: number, axis: string, object: import('three').Object3D } | null}
 */
export function intersectTransformControlsPicker(controls, raycaster) {
  const gizmo = resolveTransformControlsGizmo(controls)
  const mode = controls?.mode ?? 'translate'
  const pickerRoot = gizmo?.picker?.[mode]
  if (!controls || !pickerRoot) {
    return null
  }

  controls.updateMatrixWorld?.(true)
  gizmo.updateMatrixWorld?.(true)
  pickerRoot.updateWorldMatrix?.(true, true)

  const savedLayersMask = raycaster.layers.mask
  raycaster.layers.enableAll()

  const allIntersections = []
  raycaster.intersectObject(pickerRoot, true, allIntersections)

  raycaster.layers.mask = savedLayersMask

  for (let i = 0; i < allIntersections.length; i += 1) {
    const hit = allIntersections[i]
    if (hit.object?.visible !== false && isTransformControlsPickerAxis(hit.object?.name)) {
      return {
        distance: hit.distance,
        axis: hit.object.name,
        object: hit.object,
      }
    }
  }

  // Picker roots are intentionally invisible — raycast their named children directly.
  for (const child of pickerRoot.children) {
    const childHits = []
    raycaster.layers.enableAll()
    raycaster.intersectObject(child, true, childHits)
    raycaster.layers.mask = savedLayersMask

    for (const hit of childHits) {
      if (isTransformControlsPickerAxis(hit.object?.name)) {
        return {
          distance: hit.distance,
          axis: hit.object.name,
          object: hit.object,
        }
      }
    }
  }

  return null
}

export function countPickerObjects(pickerRoot) {
  if (!pickerRoot) {
    return 0
  }
  let count = 0
  pickerRoot.traverse((child) => {
    if (child.isMesh || child.isLine || child.isLineSegments) {
      count += 1
    }
  })
  return count
}

/**
 * @returns {{ distance: number, axis: string } | null}
 */
export function getGizmoRaycastHit(raycaster, controls = getActiveTransformControls()) {
  const hit = intersectTransformControlsPicker(controls, raycaster)
  if (!hit) {
    return null
  }
  return {
    distance: hit.distance,
    axis: hit.axis,
  }
}

export function isGizmoAxisPickerHit(raycaster, controls = getActiveTransformControls()) {
  return getGizmoRaycastHit(raycaster, controls) != null
}

export function collectGizmoPickerDiagnostics(raycaster, controls = getActiveTransformControls()) {
  const gizmo = resolveTransformControlsGizmo(controls)
  const mode = controls?.mode ?? 'translate'
  const pickerRoot = gizmo?.picker?.[mode] ?? null

  const savedLayersMask = raycaster.layers.mask
  raycaster.layers.enableAll()

  const intersections = []
  if (pickerRoot) {
    raycaster.intersectObject(pickerRoot, true, intersections)
  }

  raycaster.layers.mask = savedLayersMask

  const namedHits = intersections.filter((hit) =>
    isTransformControlsPickerAxis(hit.object?.name),
  )
  namedHits.sort((a, b) => a.distance - b.distance)
  const nearest = namedHits[0] ?? null

  return {
    gizmoPickerRootFound: Boolean(pickerRoot),
    gizmoPickerObjectCount: countPickerObjects(pickerRoot),
    gizmoPickerIntersectionCount: intersections.length,
    nearestGizmoPickerName: nearest?.object?.name ?? null,
    nearestGizmoPickerDistance: nearest?.distance ?? null,
    raycasterLayersMask: raycaster.layers.mask,
    cameraLayersMask: controls?.camera?.layers?.mask ?? null,
    pickerLayersMask: pickerRoot?.layers?.mask ?? null,
  }
}

export function logPointerRoutingDiagnostics(record) {
  if (!import.meta.env?.DEV) {
    return
  }

  globalThis.__lastPointerRoutingLog = record
  console.groupCollapsed('[pointer-routing] pointerdown')
  console.info(record)
  console.groupEnd()
}

export { isGizmoPointerActive }
