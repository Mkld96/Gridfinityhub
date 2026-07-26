import { memo, useMemo } from 'react'
import * as THREE from 'three'
import { getClearanceShellGeometry } from '../../lib/gridfinity/buildClearanceShellGeometry.js'

const CLEARANCE_MATERIAL = new THREE.MeshBasicMaterial({
  color: '#e8a838',
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
  side: THREE.DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
})

/**
 * Transparent clearance shell (normal-offset approximation). Does not modify the STL.
 * Geometry is cached per model + clearance; not rebuilt during move or orbit.
 */
function PreviewClearanceOutline({ geometry, clearanceMm }) {
  const shellGeometry = useMemo(
    () => getClearanceShellGeometry(geometry, clearanceMm),
    [geometry, clearanceMm],
  )

  if (!shellGeometry || clearanceMm <= 0) {
    return null
  }

  return (
    <mesh geometry={shellGeometry} material={CLEARANCE_MATERIAL} renderOrder={1} />
  )
}

export default memo(PreviewClearanceOutline)
