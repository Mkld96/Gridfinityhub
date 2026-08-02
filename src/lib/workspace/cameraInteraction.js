/** @type {Set<() => void>} */
const endListeners = new Set()
/** @type {Set<(next: boolean) => void>} */
const changeListeners = new Set()

let interacting = false

export function isCameraInteracting() {
  return interacting
}

export function setCameraInteracting(next) {
  if (interacting === next) {
    return
  }
  interacting = next
  for (const listener of changeListeners) {
    listener(next)
  }
  if (!next) {
    for (const listener of endListeners) {
      listener()
    }
  }
}

export function onCameraInteractionChange(listener) {
  changeListeners.add(listener)
  listener(interacting)
  return () => {
    changeListeners.delete(listener)
  }
}

export function onCameraInteractionEnd(listener) {
  endListeners.add(listener)
  return () => {
    endListeners.delete(listener)
  }
}
