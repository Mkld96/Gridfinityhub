import {
  isCameraInteracting,
  onCameraInteractionChange,
  onCameraInteractionEnd,
} from './cameraInteraction.js'

const endListeners = new Set()
const transformDraggingListeners = new Set()
const interactingChangeListeners = new Set()

let transformDragging = false
let sliderAdjusting = false
let lastEditorInteracting = isCameraInteracting()

export function isTransformDragging() {
  return transformDragging
}

export function isSliderAdjusting() {
  return sliderAdjusting
}

/** Authoritative boolean used by scheduleCutout's "editor-interacting" skip. */
export function isEditorInteracting() {
  return isCameraInteracting() || transformDragging || sliderAdjusting
}

function syncEditorInteractingNotification() {
  const next = isEditorInteracting()
  if (next === lastEditorInteracting) {
    return
  }
  lastEditorInteracting = next
  for (const listener of interactingChangeListeners) {
    listener(next)
  }
  if (!next) {
    for (const listener of endListeners) {
      listener()
    }
  }
}

export function onTransformDraggingChange(listener) {
  transformDraggingListeners.add(listener)
  listener(transformDragging)
  return () => {
    transformDraggingListeners.delete(listener)
  }
}

/**
 * Subscribe to the same derived boolean scheduleCutout uses for
 * skipped: "editor-interacting". Invoked immediately with the current value.
 */
export function onEditorInteractingChange(listener) {
  interactingChangeListeners.add(listener)
  listener(isEditorInteracting())
  return () => {
    interactingChangeListeners.delete(listener)
  }
}

export function setTransformDragging(next) {
  if (transformDragging === next) {
    return
  }
  transformDragging = next
  for (const listener of transformDraggingListeners) {
    listener(next)
  }
  syncEditorInteractingNotification()
}

export function setSliderAdjusting(next) {
  if (sliderAdjusting === next) {
    return
  }
  sliderAdjusting = next
  syncEditorInteractingNotification()
}

export function onEditorInteractionEnd(listener) {
  endListeners.add(listener)
  return () => {
    endListeners.delete(listener)
  }
}

// Keep derived editor-interacting in sync when camera orbit starts/stops.
onCameraInteractionChange(() => {
  syncEditorInteractingNotification()
})

export { isCameraInteracting, onCameraInteractionEnd }
