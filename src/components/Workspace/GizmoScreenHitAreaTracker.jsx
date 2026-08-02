import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import {
  registerGizmoScreenHitRefreshContext,
  refreshGizmoScreenHitAreas,
} from '../../lib/workspace/gizmoScreenHitRefresh.js'
import { clearGizmoScreenHitAreas } from '../../lib/workspace/gizmoScreenHitAreas.js'

/**
 * Keeps projected gizmo screen hit regions current without per-frame React state.
 */
export default function GizmoScreenHitAreaTracker({ selectedObjectId = null }) {
  const camera = useThree((state) => state.camera)
  const gl = useThree((state) => state.gl)
  const orbitControls = useThree((state) => state.controls)
  const selectedObjectIdRef = useRef(selectedObjectId)
  const refreshPendingRef = useRef(false)

  selectedObjectIdRef.current = selectedObjectId

  useEffect(() => {
    const canvas = gl.domElement
    registerGizmoScreenHitRefreshContext(
      camera,
      canvas,
      () => selectedObjectIdRef.current,
    )

    const scheduleRefresh = () => {
      if (refreshPendingRef.current) {
        return
      }
      refreshPendingRef.current = true
      requestAnimationFrame(() => {
        refreshPendingRef.current = false
        refreshGizmoScreenHitAreas(selectedObjectIdRef.current)
      })
    }

    scheduleRefresh()

    const resizeObserver = new ResizeObserver(scheduleRefresh)
    resizeObserver.observe(canvas)

    const orbit = orbitControls
    orbit?.addEventListener?.('change', scheduleRefresh)
    orbit?.addEventListener?.('end', scheduleRefresh)

    return () => {
      resizeObserver.disconnect()
      orbit?.removeEventListener?.('change', scheduleRefresh)
      orbit?.removeEventListener?.('end', scheduleRefresh)
      registerGizmoScreenHitRefreshContext(null, null, null)
      clearGizmoScreenHitAreas()
    }
  }, [camera, gl, orbitControls, selectedObjectId])

  return null
}
