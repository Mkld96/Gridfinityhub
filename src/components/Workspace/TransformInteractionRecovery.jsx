import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { getActiveBooleanCutoutJobCount } from '../../lib/booleanCutout/generateBooleanCutout.js'
import { isTransformDragging } from '../../lib/workspace/editorInteraction.js'
import {
  getTransformInteractionSnapshot,
  registerOrbitControls,
  releaseCanvasPointerCapture,
  resetTransformInteraction,
  setActivePointerId,
} from '../../lib/workspace/transformInteraction.js'
import { isGizmoPointerActive } from '../../lib/workspace/transformControlsRegistry.js'
import { clearPointerRouting } from '../../lib/workspace/pointerRoutingState.js'

const HEARTBEAT_MS = 5000

function shouldRecoverInteraction() {
  return isTransformDragging() || isGizmoPointerActive()
}

/**
 * Global interaction recovery — one mount inside the Canvas.
 * Resets stuck drag / orbit state when pointer or focus is lost.
 */
export default function TransformInteractionRecovery() {
  const controls = useThree((state) => state.controls)
  const gl = useThree((state) => state.gl)
  const lastHeartbeatRef = useRef(0)
  const frameCountRef = useRef(0)

  useEffect(() => {
    registerOrbitControls(controls)
    return () => registerOrbitControls(null)
  }, [controls])

  useEffect(() => {
    const canvas = gl.domElement

    const recover = (reason, event) => {
      clearPointerRouting(reason)
      if (!shouldRecoverInteraction()) {
        return
      }
      releaseCanvasPointerCapture(canvas, event?.pointerId ?? undefined)
      setActivePointerId(null)
      resetTransformInteraction({ controls, reason })
    }

    const handlePointerUp = (event) => {
      clearPointerRouting('pointerup')
      releaseCanvasPointerCapture(canvas, event?.pointerId ?? undefined)
      if (!isTransformDragging()) {
        setActivePointerId(null)
      }
      recover('global-pointerup', event)
    }
    const handlePointerCancel = (event) => {
      clearPointerRouting('pointercancel')
      releaseCanvasPointerCapture(canvas, event?.pointerId ?? undefined)
      if (!isTransformDragging()) {
        setActivePointerId(null)
      }
      recover('pointercancel', event)
    }
    const handleLostCapture = (event) => recover('lostpointercapture', event)
    const handleBlur = () => recover('window-blur')
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        recover('document-hidden')
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        recover('escape')
      }
    }
    const handlePointerDown = (event) => {
      if (event.target === canvas) {
        setActivePointerId(event.pointerId)
      }
    }

    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerCancel)
    window.addEventListener('blur', handleBlur)
    document.addEventListener('visibilitychange', handleVisibility)
    document.addEventListener('keydown', handleKeyDown)
    canvas.addEventListener('lostpointercapture', handleLostCapture)
    canvas.addEventListener('pointerdown', handlePointerDown)

    return () => {
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
      window.removeEventListener('blur', handleBlur)
      document.removeEventListener('visibilitychange', handleVisibility)
      document.removeEventListener('keydown', handleKeyDown)
      canvas.removeEventListener('lostpointercapture', handleLostCapture)
      canvas.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [controls, gl])

  useFrame((state) => {
    frameCountRef.current += 1

    if (!import.meta.env.DEV || import.meta.env.VITE_GRIDFINITY_PERF_VERBOSE !== '1') {
      return
    }

    const now = performance.now()
    if (now - lastHeartbeatRef.current < HEARTBEAT_MS) {
      return
    }
    lastHeartbeatRef.current = now

    const { memory, render: renderInfo } = state.gl.info
    console.info('[editor-heartbeat]', {
      ...getTransformInteractionSnapshot(),
      frame: frameCountRef.current,
      activeWorkers: getActiveBooleanCutoutJobCount(),
      geometries: memory.geometries,
      textures: memory.textures,
      renderCalls: renderInfo.calls,
    })
  })

  return null
}
