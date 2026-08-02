import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { pointerEventToNdc } from '../../lib/workspace/gizmoPickerDetection.js'
import { logGizmoTargetIdentity } from '../../lib/workspace/gizmoScreenHitAreas.js'
import {
  clearGizmoScreenHitAreas,
  refreshGizmoScreenHitAreas,
  registerGizmoScreenHitRefreshContext,
} from '../../lib/workspace/gizmoScreenHitRefresh.js'
import { routePointerDown } from '../../lib/workspace/pointerRouter.js'
import { clearPointerRouting } from '../../lib/workspace/pointerRoutingState.js'
import { invalidateGizmoInteractionData } from '../../lib/workspace/transformControlsRegistry.js'

/**
 * Canvas capture-phase pointer router — runs before R3F dispatches mesh events.
 */
export default function WorkspacePointerRouter({
  selectedObjectId = null,
  selectedObjectIds = [],
  onSelectObject,
  resolveCutoutObject = null,
}) {
  const { camera, gl, scene, raycaster } = useThree()
  const selectedObjectIdRef = useRef(selectedObjectId)
  const selectedObjectIdsRef = useRef(selectedObjectIds)
  const onSelectObjectRef = useRef(onSelectObject)
  const resolveCutoutObjectRef = useRef(resolveCutoutObject)

  selectedObjectIdRef.current = selectedObjectId
  selectedObjectIdsRef.current = selectedObjectIds
  onSelectObjectRef.current = onSelectObject
  resolveCutoutObjectRef.current = resolveCutoutObject

  useEffect(() => {
    invalidateGizmoInteractionData()
    clearGizmoScreenHitAreas()
    requestAnimationFrame(() => {
      refreshGizmoScreenHitAreas(selectedObjectIdRef.current)
      logGizmoTargetIdentity(selectedObjectIdRef.current)
    })
  }, [selectedObjectId])

  useEffect(() => {
    const canvas = gl.domElement
    registerGizmoScreenHitRefreshContext(
      camera,
      canvas,
      () => selectedObjectIdRef.current,
    )

    const handlePointerDown = (event) => {
      if (event.target !== canvas || event.button !== 0) {
        return
      }

      const calculatedNdc = pointerEventToNdc(event, canvas)

      raycaster.setFromCamera(
        { x: calculatedNdc.x, y: calculatedNdc.y },
        camera,
      )
      scene.updateMatrixWorld(true)

      routePointerDown({
        pointerId: event.pointerId,
        raycaster,
        camera,
        canvas,
        selectedObjectId: selectedObjectIdRef.current,
        selectedObjectIds: selectedObjectIdsRef.current,
        resolveCutoutObject: (objectId) =>
          resolveCutoutObjectRef.current?.(objectId) ?? null,
        onSelectObject: (objectId, options) =>
          onSelectObjectRef.current?.(objectId, options),
        nativeClientX: event.clientX,
        nativeClientY: event.clientY,
        calculatedNdc: { x: calculatedNdc.x, y: calculatedNdc.y },
        toggleSelection: event.ctrlKey || event.metaKey || event.shiftKey,
      })
    }

    const handlePointerUp = (event) => {
      if (event.button !== 0) {
        return
      }
      clearPointerRouting('pointerup')
    }

    canvas.addEventListener('pointerdown', handlePointerDown, { capture: true })
    canvas.addEventListener('pointerup', handlePointerUp, { capture: true })
    canvas.addEventListener('pointercancel', handlePointerUp, { capture: true })

    return () => {
      canvas.removeEventListener('pointerdown', handlePointerDown, { capture: true })
      canvas.removeEventListener('pointerup', handlePointerUp, { capture: true })
      canvas.removeEventListener('pointercancel', handlePointerUp, { capture: true })
      registerGizmoScreenHitRefreshContext(null, null, null)
    }
  }, [camera, gl, scene, raycaster])

  return null
}
