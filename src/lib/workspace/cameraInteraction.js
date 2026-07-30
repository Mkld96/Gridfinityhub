/** @type {Set<() => void>} */
const endListeners = new Set()

let interacting = false

export function isCameraInteracting() {
  return interacting
}

export function setCameraInteracting(next) {
  if (interacting === next) {
    return
  }
  interacting = next
  if (!next) {
    for (const listener of endListeners) {
      listener()
    }
  }
}

export function onCameraInteractionEnd(listener) {
  endListeners.add(listener)
  return () => {
    endListeners.delete(listener)
  }
}
