import { useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  collectInstantCutoutVolumeMaskMeshes,
  executeInstantCutoutVolumePass,
  findVisibleGridfinityBlankMesh,
  INSTANT_CUTOUT_PRODUCTION_USE_FRAME_PRIORITY,
  logInstantCutoutProductionDiagnosticsOnce,
  logInstantCutoutRenderOwnerOnce,
  logWorkspaceRenderOwnerOnce,
  restoreInstantCutoutVolumePassScene,
  runInstantCutoutFallbackRender,
} from '../../lib/booleanCutout/instantCutoutVolumePass.js'
import { isMultiObjectEditor } from '../../lib/booleanCutout/instantCutoutPolicy.js'

function safeLogWorkspaceRenderOwnerOnce(snapshot) {
  try {
    logWorkspaceRenderOwnerOnce(snapshot)
  } catch (error) {
    console.warn('[workspace-render-owner] diagnostic-failed', error)
  }
}

/**
 * Single authoritative multi-object volume-stencil production render owner.
 * Mounted only when enabledObjectCount >= 2 and stencil is available.
 */
export default function InstantCutoutVolumePass({
  enabledObjectCount = 0,
  masksReady = false,
}) {
  const { gl: renderer, scene, camera } = useThree()

  useEffect(() => {
    return () => {
      restoreInstantCutoutVolumePassScene(scene, renderer)
    }
  }, [renderer, scene])

  useFrame(() => {
    const masks = collectInstantCutoutVolumeMaskMeshes(scene)
    const blankMesh = findVisibleGridfinityBlankMesh(scene)
    const canRunControlledPass = Boolean(
      masksReady && blankMesh && masks.back.length > 0,
    )

    try {
      logInstantCutoutRenderOwnerOnce({
        isMultiObjectEditor: enabledObjectCount >= 2,
        ownerMounted: true,
        productionPassActive: canRunControlledPass,
        useFramePriority: INSTANT_CUTOUT_PRODUCTION_USE_FRAME_PRIORITY,
        defaultR3FRenderSuppressed: true,
        maskCount: masks.back.length,
        binMeshAvailable: Boolean(blankMesh),
        masksReady,
        enabledObjectCount,
        fallbackRenderUsed: !canRunControlledPass,
      })
    } catch (error) {
      console.warn('[instant-cutout-render-owner] diagnostic-failed', error)
    }

    if (!canRunControlledPass) {
      runInstantCutoutFallbackRender({ renderer, scene, camera })
      safeLogWorkspaceRenderOwnerOnce({
        enabledObjectCount,
        isMultiObjectEditor: isMultiObjectEditor(enabledObjectCount),
        instantCutoutOwnerMounted: true,
        positivePriorityOwnerCount: 1,
        renderMode: 'instant-cutout-controlled',
        fallbackRenderUsed: true,
      })
      return
    }

    renderer.autoClear = false
    const stats = executeInstantCutoutVolumePass({
      renderer,
      scene,
      camera,
      masksReady,
      enabledObjectCount,
    })
    try {
      logInstantCutoutProductionDiagnosticsOnce(stats)
    } catch (error) {
      console.warn('[instant-cutout-volume-pass] diagnostic-failed', error)
    }
    safeLogWorkspaceRenderOwnerOnce({
      enabledObjectCount,
      isMultiObjectEditor: isMultiObjectEditor(enabledObjectCount),
      instantCutoutOwnerMounted: true,
      positivePriorityOwnerCount: 1,
      renderMode: 'instant-cutout-controlled',
      fallbackRenderUsed: false,
    })
  }, INSTANT_CUTOUT_PRODUCTION_USE_FRAME_PRIORITY)

  return null
}
