import * as THREE from 'three'
import { diagnosticsEnabled } from '../diagnostics/gridfinityDiagnostics.js'
import {
  getActiveSelectedObjectId,
  getActiveTransformControls,
  getGizmoInteractionRevision,
  getTransformControlsIdentitySnapshot,
  isGizmoRoutingReady,
  markGizmoInteractionReady,
  setGizmoRoutingReady,
  resolveTransformControlsGizmo,
} from './transformControlsRegistry.js'
import { findObjectIdForGroup, getObjectGroup } from './objectGroupRegistry.js'
import { isTransformControlsPickerAxis } from './gizmoPickerDetection.js'

/** Screen-space click tolerance around projected gizmo handle bounds (CSS px). */
export const GIZMO_SCREEN_HIT_PADDING_PX = 8

const _box = new THREE.Box3()
const _corner = new THREE.Vector3()
const _projected = new THREE.Vector3()

/** @type {{
 *   regions: Array<{ axis: string, minX: number, minY: number, maxX: number, maxY: number, selectedObjectId: string | null, revision: number }>,
 *   selectedObjectId: string | null,
 *   revision: number,
 *   transformTargetUuid: string | null,
 *   pickerRootUuid: string | null,
 *   helperUuid: string | null,
 *   updatedAt: number,
 * }} */
export const gizmoScreenHitAreasRef = {
  current: {
    regions: [],
    selectedObjectId: null,
    revision: 0,
    transformTargetUuid: null,
    pickerRootUuid: null,
    helperUuid: null,
    updatedAt: 0,
  },
}

function isHandleEnabled(controls, axisName) {
  switch (axisName) {
    case 'X':
      return controls.showX !== false
    case 'Y':
      return controls.showY !== false
    case 'Z':
      return controls.showZ !== false
    case 'XY':
      return controls.showXY !== false
    case 'YZ':
      return controls.showYZ !== false
    case 'XZ':
      return controls.showXZ !== false
    case 'XYZ':
      return true
    case 'E':
      return controls.showE !== false
    case 'XYZE':
      return controls.showXYZE !== false
    default:
      return isTransformControlsPickerAxis(axisName)
  }
}

function expandScreenRect(rect, paddingPx) {
  return {
    minX: rect.minX - paddingPx,
    minY: rect.minY - paddingPx,
    maxX: rect.maxX + paddingPx,
    maxY: rect.maxY + paddingPx,
  }
}

export function projectObjectToClientRect(object, camera, canvasRect) {
  if (!object || !camera || !canvasRect?.width || !canvasRect?.height) {
    return null
  }

  _box.setFromObject(object)
  if (_box.isEmpty()) {
    return null
  }

  const { min, max } = _box
  const xs = [min.x, max.x]
  const ys = [min.y, max.y]
  const zs = [min.z, max.z]

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let anyInFront = false

  for (let xi = 0; xi < 2; xi += 1) {
    for (let yi = 0; yi < 2; yi += 1) {
      for (let zi = 0; zi < 2; zi += 1) {
        _corner.set(xs[xi], ys[yi], zs[zi])
        _projected.copy(_corner).project(camera)
        if (_projected.z < -1 || _projected.z > 1) {
          continue
        }
        anyInFront = true
        const clientX = canvasRect.left + (_projected.x * 0.5 + 0.5) * canvasRect.width
        const clientY = canvasRect.top + (-_projected.y * 0.5 + 0.5) * canvasRect.height
        minX = Math.min(minX, clientX)
        minY = Math.min(minY, clientY)
        maxX = Math.max(maxX, clientX)
        maxY = Math.max(maxY, clientY)
      }
    }
  }

  if (!anyInFront || !Number.isFinite(minX)) {
    return null
  }

  return { minX, minY, maxX, maxY }
}

export function clearGizmoScreenHitAreas() {
  gizmoScreenHitAreasRef.current = {
    regions: [],
    selectedObjectId: null,
    revision: getGizmoInteractionRevision(),
    transformTargetUuid: null,
    pickerRootUuid: null,
    helperUuid: null,
    updatedAt: performance.now(),
  }
}

function resolveAttachedObjectId(controls, selectedObjectId) {
  const attached = controls?.object ?? null
  if (!attached) {
    return null
  }
  if (selectedObjectId) {
    const expectedGroup = getObjectGroup(selectedObjectId)
    if (expectedGroup && expectedGroup !== attached) {
      return findObjectIdForGroup(attached)
    }
    return selectedObjectId
  }
  return findObjectIdForGroup(attached)
}

function controlsMatchSelectedObject(controls, selectedObjectId) {
  if (!controls?.object || !selectedObjectId) {
    return false
  }
  const expectedGroup = getObjectGroup(selectedObjectId)
  return Boolean(expectedGroup && expectedGroup === controls.object)
}

/**
 * Rebuild screen-space interaction regions from TransformControls picker meshes.
 */
export function updateGizmoScreenHitAreas({
  camera,
  canvas,
  controls = getActiveTransformControls(),
  selectedObjectId = getActiveSelectedObjectId(),
  paddingPx = GIZMO_SCREEN_HIT_PADDING_PX,
}) {
  if (!camera || !canvas) {
    clearGizmoScreenHitAreas()
    return gizmoScreenHitAreasRef.current.regions
  }

  const canvasRect = canvas.getBoundingClientRect()
  const revision = getGizmoInteractionRevision()

  if (
    !controls?.enabled ||
    controls.object == null ||
    controls._root?.visible === false ||
    (selectedObjectId && !controlsMatchSelectedObject(controls, selectedObjectId))
  ) {
    clearGizmoScreenHitAreas()
    return gizmoScreenHitAreasRef.current.regions
  }

  const gizmo = resolveTransformControlsGizmo(controls)
  const mode = controls.mode ?? 'translate'
  const pickerRoot = gizmo?.picker?.[mode]
  if (!gizmo || !pickerRoot) {
    clearGizmoScreenHitAreas()
    return gizmoScreenHitAreasRef.current.regions
  }

  const ownerObjectId = resolveAttachedObjectId(controls, selectedObjectId)
  const helper = controls.getHelper?.()

  controls.object.updateMatrixWorld(true)
  helper?.updateMatrixWorld?.(true)
  gizmo.updateMatrixWorld(true)
  pickerRoot.updateWorldMatrix(true, true)

  const regions = []

  for (const child of pickerRoot.children) {
    const axis = child.name
    if (!isTransformControlsPickerAxis(axis) || !isHandleEnabled(controls, axis)) {
      continue
    }

    child.updateWorldMatrix(true, false)
    const screenRect = projectObjectToClientRect(child, camera, canvasRect)
    if (!screenRect) {
      continue
    }

    const padded = expandScreenRect(screenRect, paddingPx)
    regions.push({
      axis,
      selectedObjectId: ownerObjectId,
      revision,
      ...padded,
    })
  }

  gizmoScreenHitAreasRef.current = {
    regions,
    selectedObjectId: ownerObjectId,
    revision,
    transformTargetUuid: controls.object.uuid,
    pickerRootUuid: pickerRoot.uuid,
    helperUuid: helper?.uuid ?? null,
    updatedAt: performance.now(),
  }

  if (
    regions.length > 0 &&
    ownerObjectId &&
    (!selectedObjectId || ownerObjectId === selectedObjectId)
  ) {
    markGizmoInteractionReady()
  } else {
    setGizmoRoutingReady(false)
  }

  return regions
}

/**
 * @returns {{ hit: boolean, axis: string | null, region: object | null, stale: boolean }}
 */
export function hitTestGizmoScreenZone(clientX, clientY, selectedObjectId = getActiveSelectedObjectId()) {
  if (clientX == null || clientY == null) {
    return { hit: false, axis: null, region: null, stale: false }
  }

  const state = gizmoScreenHitAreasRef.current
  if (
    selectedObjectId &&
    state.selectedObjectId &&
    state.selectedObjectId !== selectedObjectId
  ) {
    return { hit: false, axis: null, region: null, stale: true }
  }

  if (
    selectedObjectId &&
    state.revision !== getGizmoInteractionRevision()
  ) {
    return { hit: false, axis: null, region: null, stale: true }
  }

  for (const region of state.regions) {
    if (selectedObjectId && region.selectedObjectId && region.selectedObjectId !== selectedObjectId) {
      continue
    }
    if (
      clientX >= region.minX &&
      clientX <= region.maxX &&
      clientY >= region.minY &&
      clientY <= region.maxY
    ) {
      return { hit: true, axis: region.axis, region, stale: false }
    }
  }

  return { hit: false, axis: null, region: null, stale: false }
}

export const lastPointerClientRef = {
  current: { clientX: null, clientY: null, pointerId: null },
}

export function setLastPointerClient({ clientX, clientY, pointerId }) {
  lastPointerClientRef.current = { clientX, clientY, pointerId }
}

export function clearLastPointerClient() {
  lastPointerClientRef.current = { clientX: null, clientY: null, pointerId: null }
}

export function isPointerInGizmoScreenShield(clientX, clientY, selectedObjectId = getActiveSelectedObjectId()) {
  return hitTestGizmoScreenZone(clientX, clientY, selectedObjectId).hit
}

export function logGizmoTargetIdentity(selectedObjectId) {
  if (!diagnosticsEnabled) {
    return getTransformControlsIdentitySnapshot(selectedObjectId)
  }

  const snapshot = {
    ...getTransformControlsIdentitySnapshot(selectedObjectId),
    resolvedPlacementGroupObjectId: getObjectGroup(selectedObjectId)?.uuid ?? null,
    currentHitRegionOwnerObjectId: gizmoScreenHitAreasRef.current.selectedObjectId,
    currentHitRegionRevision: gizmoScreenHitAreasRef.current.revision,
    gizmoRoutingReady: isGizmoRoutingReady(),
  }

  console.info('[gizmo-target-identity]', snapshot)
  return snapshot
}
