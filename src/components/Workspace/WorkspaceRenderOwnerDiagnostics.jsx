import { useFrame } from '@react-three/fiber'
import { logWorkspaceRenderOwnerOnce } from '../../lib/booleanCutout/instantCutoutVolumePass.js'
import { isMultiObjectEditor } from '../../lib/booleanCutout/instantCutoutPolicy.js'

/**
 * Observes workspace render ownership when the instant-cutout owner is not mounted.
 */
export default function WorkspaceRenderOwnerDiagnostics({
  enabledObjectCount = 0,
  instantCutoutOwnerMounted = false,
}) {
  useFrame(() => {
    if (instantCutoutOwnerMounted) {
      return
    }

    try {
      logWorkspaceRenderOwnerOnce({
        enabledObjectCount,
        isMultiObjectEditor: isMultiObjectEditor(enabledObjectCount),
        instantCutoutOwnerMounted: false,
        positivePriorityOwnerCount: 0,
        renderMode: 'r3f-automatic',
        fallbackRenderUsed: false,
      })
    } catch (error) {
      console.warn('[workspace-render-owner] diagnostic-failed', error)
    }
  })

  return null
}
