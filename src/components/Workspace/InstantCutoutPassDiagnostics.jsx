import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import {
  buildInstantCutoutDebugSnapshot,
  buildInstantCutoutMaskStateFingerprint,
  buildInstantCutoutStencilDebugSnapshot,
  getInstantCutoutConfigSnapshot,
  getInstantCutoutMaskStateSnapshot,
} from '../../lib/booleanCutout/instantCutoutMaterials.js'
import { diagnosticsEnabled } from '../../lib/diagnostics/gridfinityDiagnostics.js'

/**
 * Instant-cutout diagnostics only — inspects scene state, does not render.
 * Mounted only in multi-object mode; uses default useFrame priority.
 */
export default function InstantCutoutPassDiagnostics({
  enabledObjectCount = 0,
  enabledObjectIds = [],
  closedProxyCount = 0,
  eligibleObjectCount = 0,
  componentMounted = false,
  masksReady = false,
}) {
  const { gl: renderer, scene, camera } = useThree()
  const configLoggedRef = useRef(false)
  const debugLoggedRef = useRef(false)
  const stencilDebugLoggedRef = useRef(false)
  const lastMaskStateFingerprintRef = useRef(null)

  useFrame(() => {
    if (!stencilDebugLoggedRef.current && enabledObjectCount >= 2) {
      stencilDebugLoggedRef.current = true
      console.info(
        '[instant-cutout-stencil-debug]',
        buildInstantCutoutStencilDebugSnapshot({
          gl: renderer,
          scene,
          camera,
          componentMounted,
          enabledObjectCount,
          closedProxyCount,
        }),
      )
    }

    if (!diagnosticsEnabled) {
      return
    }

    if (!debugLoggedRef.current && enabledObjectCount >= 2) {
      debugLoggedRef.current = true
      console.info(
        '[instant-cutout-debug]',
        buildInstantCutoutDebugSnapshot({
          gl: renderer,
          scene,
          enabledObjectCount,
          enabledObjectIds,
          closedProxyCount,
          eligibleObjectCount,
          componentMounted,
          masksReady,
          manualRenderPassActive: masksReady,
        }),
      )
    }

    if (!configLoggedRef.current) {
      const config = getInstantCutoutConfigSnapshot({
        gl: renderer,
        scene,
        enabledObjectCount,
      })
      configLoggedRef.current = true
      console.info('[instant-cutout-config]', config)

      if (config.visibleBinCount !== 1) {
        console.warn('[instant-cutout-config] expected exactly one visible bin', {
          visibleBinCount: config.visibleBinCount,
        })
      }
      if (masksReady && !config.multiBlankUsesStencilMaterial) {
        console.warn('[instant-cutout-config] multi-object blank is not stencil-aware', {
          blankMaterialStencilWrite: config.blankMaterialStencilWrite,
          blankMaterialStencilFunc: config.blankMaterialStencilFunc,
        })
      }
    }

    const maskState = getInstantCutoutMaskStateSnapshot({
      gl: renderer,
      scene,
      enabledObjectCount,
      closedProxyCount,
    })
    const fingerprint = buildInstantCutoutMaskStateFingerprint(maskState)
    if (lastMaskStateFingerprintRef.current === fingerprint) {
      return
    }
    lastMaskStateFingerprintRef.current = fingerprint
    console.info('[instant-cutout-mask-state]', maskState)
  })

  return null
}
