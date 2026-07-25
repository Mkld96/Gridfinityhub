import { useMemo } from 'react'
import PreviewClearanceOutline from './PreviewClearanceOutline.jsx'
import { getCombinedRotation } from '../../lib/modelOrientation/modelView.js'
import { resolveModelPlacement } from '../../lib/modelOrientation/resolveModelPlacement.js'

export default function UploadedModel({
  geometry,
  autoOrientation,
  userRotation,
  positionOffset = { x: 0, y: 0, z: 0 },
  binPreview,
}) {
  const rotation = useMemo(
    () => getCombinedRotation(autoOrientation, userRotation),
    [autoOrientation, userRotation],
  )

  const position = useMemo(() => {
    const base = resolveModelPlacement(geometry, rotation, binPreview)
    return [
      base.x + positionOffset.x,
      base.y + positionOffset.y,
      base.z + positionOffset.z,
    ]
  }, [geometry, rotation, positionOffset, binPreview])

  return (
    <group position={position} quaternion={rotation}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color="#6b9bd1"
          metalness={0.1}
          roughness={0.55}
        />
      </mesh>
      {binPreview?.visible ? (
        <PreviewClearanceOutline
          geometry={geometry}
          clearanceMm={binPreview.previewClearanceMm}
        />
      ) : null}
    </group>
  )
}
