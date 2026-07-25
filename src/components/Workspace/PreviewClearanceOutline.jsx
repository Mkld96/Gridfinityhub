import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { buildClearanceShellGeometry } from '../../lib/gridfinity/buildClearanceShellGeometry.js'

/**
 * Transparent clearance shell (normal-offset approximation). Does not modify the STL.
 */
export default function PreviewClearanceOutline({ geometry, clearanceMm }) {
  const shellGeometry = useMemo(
    () => buildClearanceShellGeometry(geometry, clearanceMm),
    [geometry, clearanceMm],
  )

  useEffect(() => {
    return () => {
      shellGeometry?.dispose()
    }
  }, [shellGeometry])

  if (!shellGeometry) {
    return null
  }

  return (
    <mesh geometry={shellGeometry} renderOrder={1}>
      <meshStandardMaterial
        color="#e8a838"
        transparent
        opacity={0.24}
        depthWrite={false}
        side={THREE.DoubleSide}
        metalness={0.04}
        roughness={0.88}
        polygonOffset
        polygonOffsetFactor={-1}
        polygonOffsetUnits={-1}
      />
    </mesh>
  )
}
