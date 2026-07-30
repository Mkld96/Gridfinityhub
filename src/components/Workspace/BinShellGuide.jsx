import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'

const SHELL_MATERIAL = new THREE.LineBasicMaterial({
  color: '#6a7a94',
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
})

const BASE_MATERIAL = new THREE.MeshStandardMaterial({
  color: '#2a2f3a',
  metalness: 0.05,
  roughness: 0.9,
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
  side: THREE.DoubleSide,
})

function noopRaycast() {}

/**
 * Lightweight visual bin shell (wireframe + faint base). Not export geometry.
 */
function BinShellGuide({ widthMm, depthMm, heightMm, baseHeightMm = 7 }) {
  const shellGeometry = useMemo(() => {
    const box = new THREE.BoxGeometry(widthMm, heightMm, depthMm)
    const edges = new THREE.EdgesGeometry(box)
    box.dispose()
    return edges
  }, [widthMm, depthMm, heightMm])

  const baseGeometry = useMemo(
    () => new THREE.BoxGeometry(widthMm, baseHeightMm, depthMm),
    [widthMm, depthMm, baseHeightMm],
  )

  useEffect(() => {
    return () => {
      shellGeometry.dispose()
      baseGeometry.dispose()
    }
  }, [shellGeometry, baseGeometry])

  const shellCenterY = heightMm / 2
  const baseCenterY = baseHeightMm / 2

  return (
    <group name="bin-shell-guide" raycast={noopRaycast}>
      <lineSegments
        geometry={shellGeometry}
        material={SHELL_MATERIAL}
        position={[0, shellCenterY, 0]}
        raycast={noopRaycast}
      />
      <mesh
        geometry={baseGeometry}
        material={BASE_MATERIAL}
        position={[0, baseCenterY, 0]}
        raycast={noopRaycast}
      />
    </group>
  )
}

export default memo(BinShellGuide)
