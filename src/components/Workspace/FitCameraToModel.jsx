import { useLayoutEffect } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  computeWorldBoundingBox,
  getCombinedRotation,
} from '../../lib/modelOrientation/modelView.js'
import { resolveModelPlacement } from '../../lib/modelOrientation/resolveModelPlacement.js'
import { GRIDFINITY_UNIT_MM } from '../../lib/gridfinity/recommendGridSize.js'

const DEFAULT_VIEW_DIRECTION = new THREE.Vector3(1, 0.75, 1).normalize()
const FIT_MARGIN = 1.35
const _binBox = new THREE.Box3()

function getModelWorldBox(geometry, rotation, positionOffset, binPreview) {
  const position = resolveModelPlacement(geometry, rotation, binPreview)
  position.x += positionOffset.x
  position.y += positionOffset.y
  position.z += positionOffset.z
  return computeWorldBoundingBox(geometry, rotation, position)
}

function getBinWorldBox(gridX, gridY, heightMm) {
  const width = gridX * GRIDFINITY_UNIT_MM
  const depth = gridY * GRIDFINITY_UNIT_MM
  _binBox.min.set(-width / 2, 0, -depth / 2)
  _binBox.max.set(width / 2, heightMm, depth / 2)
  return _binBox.clone()
}

export default function FitCameraToModel({
  geometry,
  autoOrientation,
  userRotation,
  positionOffset,
  fitKey,
  binPreview,
}) {
  const controls = useThree((state) => state.controls)
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    if (!geometry || !controls || !autoOrientation || !userRotation) {
      return
    }

    const rotation = getCombinedRotation(autoOrientation, userRotation)
    let box = getModelWorldBox(
      geometry,
      rotation,
      positionOffset ?? { x: 0, y: 0, z: 0 },
      binPreview,
    )

    if (binPreview?.visible) {
      const binBox = getBinWorldBox(
        binPreview.gridX,
        binPreview.gridY,
        binPreview.heightMm,
      )
      box = box.union(binBox)
    }

    const center = new THREE.Vector3()
    const size = new THREE.Vector3()
    box.getCenter(center)
    box.getSize(size)

    const radius = Math.max(size.x, size.y, size.z) * 0.5
    const verticalFov = (camera.fov * Math.PI) / 180
    const distance = (radius / Math.sin(verticalFov / 2)) * FIT_MARGIN

    controls.target.copy(center)
    camera.position
      .copy(center)
      .add(DEFAULT_VIEW_DIRECTION.clone().multiplyScalar(distance))

    camera.near = Math.max(0.01, distance / 200)
    camera.far = Math.max(200, distance * 25)
    camera.updateProjectionMatrix()

    controls.minDistance = Math.max(0.5, radius * 0.2)
    controls.maxDistance = Math.max(35, distance * 4)
    controls.update()
    invalidate()
  }, [
    geometry,
    autoOrientation,
    userRotation,
    positionOffset,
    fitKey,
    binPreview,
    controls,
    camera,
    invalidate,
  ])

  return null
}
