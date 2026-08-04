import { setSliderAdjusting } from '../workspace/editorInteraction.js'

export function bindSliderInteractionHandlers({ onStart, onEnd }) {
  return {
    onPointerDown: () => {
      setSliderAdjusting(true)
      onStart?.()
    },
    onPointerUp: () => {
      setSliderAdjusting(false)
      onEnd?.()
    },
    onPointerLeave: () => {
      setSliderAdjusting(false)
      onEnd?.()
    },
    onBlur: () => {
      setSliderAdjusting(false)
      onEnd?.()
    },
  }
}
