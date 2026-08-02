import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { restoreInstantCutoutVolumePassScene } from '../../lib/booleanCutout/instantCutoutVolumePass.js'
import { ENABLE_EXPERIMENTAL_STENCIL_CUTOUT } from '../../lib/booleanCutout/instantCutoutFeatureConfig.js'

/**
 * Restores any experimental stencil layer state when the flag is disabled.
 */
export default function InstantCutoutExperimentalCleanup() {
  const { gl: renderer, scene } = useThree()

  useEffect(() => {
    if (ENABLE_EXPERIMENTAL_STENCIL_CUTOUT) {
      return undefined
    }
    restoreInstantCutoutVolumePassScene(scene, renderer)
    return undefined
  }, [renderer, scene])

  return null
}
