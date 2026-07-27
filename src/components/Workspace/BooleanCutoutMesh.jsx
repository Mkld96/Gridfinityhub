import { memo } from 'react'
import * as THREE from 'three'

const CUTOUT_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#d7e6f5',
  metalness: 0,
  roughness: 0.7,
  flatShading: true,
  side: THREE.FrontSide,
})
CUTOUT_MATERIAL.needsUpdate = true

function BooleanCutoutMesh({ geometry }) {
  if (!geometry) {
    return null
  }

  // geometry is render-only (non-indexed for flat shading), not used for export.
  return (
    <mesh
      name="boolean-cutout-result"
      geometry={geometry}
      material={CUTOUT_MATERIAL}
      raycast={() => null}
    />
  )
}

export default memo(BooleanCutoutMesh)
