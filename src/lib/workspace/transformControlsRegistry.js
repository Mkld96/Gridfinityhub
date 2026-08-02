/** @type {import('three/examples/jsm/controls/TransformControls.js').TransformControls | null} */
let activeTransformControls = null

/** @type {string | null} */
let activeSelectedObjectId = null

let gizmoPointerActive = false
let gizmoInteractionRevision = 0
let gizmoRoutingReady = false

export function setActiveTransformControls(controls, selectedObjectId = null) {
  const changed =
    activeTransformControls !== controls ||
    activeSelectedObjectId !== (selectedObjectId ?? null)

  activeTransformControls = controls ?? null
  activeSelectedObjectId = controls ? (selectedObjectId ?? null) : null

  if (!controls) {
    gizmoPointerActive = false
    gizmoRoutingReady = false
  }

  if (changed) {
    gizmoInteractionRevision += 1
  }
}

export function getActiveTransformControls() {
  return activeTransformControls
}

export function getActiveSelectedObjectId() {
  return activeSelectedObjectId
}

export function getGizmoInteractionRevision() {
  return gizmoInteractionRevision
}

export function setGizmoRoutingReady(ready) {
  gizmoRoutingReady = Boolean(ready)
}

export function isGizmoRoutingReady() {
  return gizmoRoutingReady
}

export function invalidateGizmoInteractionData() {
  gizmoInteractionRevision += 1
  gizmoRoutingReady = false
}

export function markGizmoInteractionReady() {
  gizmoRoutingReady = true
}

export function setGizmoPointerActive(next) {
  gizmoPointerActive = Boolean(next)
}

export function isGizmoPointerActive() {
  return gizmoPointerActive
}

/**
 * @param {import('three/examples/jsm/controls/TransformControls.js').TransformControls | null | undefined} controls
 */
export function resolveTransformControlsGizmo(controls = activeTransformControls) {
  if (!controls) {
    return null
  }
  return controls._gizmo ?? controls.gizmo ?? null
}

export function getActiveGizmoPickerRoot() {
  const controls = activeTransformControls
  if (!controls?.enabled) {
    return null
  }

  const mode = controls.mode ?? 'translate'
  const pickerRoot = resolveTransformControlsGizmo(controls)?.picker?.[mode]
  if (!pickerRoot) {
    return null
  }

  return pickerRoot
}

export function getTransformControlsIdentitySnapshot(selectedObjectId = activeSelectedObjectId) {
  const controls = activeTransformControls
  const attached = controls?.object ?? null
  const hasHelperAccessor = typeof controls?.getHelper === 'function'
  const helper = hasHelperAccessor ? controls.getHelper() : null

  return {
    selectedObjectId,
    activeSelectedObjectId,
    transformControlsAttachedObjectUuid: attached?.uuid ?? null,
    transformControlsAttachedObjectName: attached?.name ?? null,
    gizmoHelperUuid: helper?.uuid ?? null,
    helperAvailable: Boolean(helper),
    helperAccessUnsupported: Boolean(controls && !hasHelperAccessor),
    gizmoPickerRootUuid: getActiveGizmoPickerRoot()?.uuid ?? null,
    gizmoInteractionRevision,
    gizmoRoutingReady,
  }
}
