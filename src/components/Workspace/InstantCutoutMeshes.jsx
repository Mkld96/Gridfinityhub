import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import { configureCutterStencilMeshLayers } from '../../lib/booleanCutout/instantCutoutVolumePass.js'
import {
  createInstantCutoutMaskBackMaterial,
  createInstantCutoutMaskFrontMaterial,
} from '../../lib/booleanCutout/instantCutoutMaterials.js'

function noopRaycast() {}

/**
 * Invisible cutter volume stencil meshes for the controlled multi-object pass.
 */
function InstantCutoutMeshes({ cutterGeometry = null, objectId = null }) {
  const maskBackMaterial = useMemo(() => createInstantCutoutMaskBackMaterial(), [])
  const maskFrontMaterial = useMemo(() => createInstantCutoutMaskFrontMaterial(), [])
  const backRef = useRef(null)
  const frontRef = useRef(null)

  useLayoutEffect(() => {
    configureCutterStencilMeshLayers(backRef.current)
    configureCutterStencilMeshLayers(frontRef.current)
  }, [cutterGeometry])

  if (!cutterGeometry) {
    return null
  }

  return (
    <>
      <mesh
        ref={backRef}
        name="instant-cutout-mask-back"
        geometry={cutterGeometry}
        material={maskBackMaterial}
        visible
        userData={{ objectId }}
        raycast={noopRaycast}
      />
      <mesh
        ref={frontRef}
        name="instant-cutout-mask-front"
        geometry={cutterGeometry}
        material={maskFrontMaterial}
        visible
        userData={{ objectId }}
        raycast={noopRaycast}
      />
    </>
  )
}

export default memo(InstantCutoutMeshes)
