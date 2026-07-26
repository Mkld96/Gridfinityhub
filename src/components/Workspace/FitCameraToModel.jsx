import { useLayoutEffect, memo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import {
  computeWorldBoundingBox,
  getCombinedRotation,
} from '../../lib/modelOrientation/modelView.js'
import { resolveModelPlacement } from '../../lib/modelOrientation/resolveModelPlacement.js'

const DEFAULT_VIEW_DIRECTION = new THREE.Vector3(1, 0.75, 1).normalize()
const FIT_MARGIN = 1.35
const _binBox = new THREE.Box3()
const _placement = new THREE.Vector3()
const _fitOffset = new THREE.Vector3()
const _center = new THREE.Vector3()
const _size = new THREE.Vector3()
const _worldBox = new THREE.Box3()

function getModelWorldBox(geometry, rotation, positionOffset, binPreview) {
  const base = resolveModelPlacement(geometry, rotation, binPreview)
  _placement.set(
    base.x + (positionOffset?.x ?? 0),
    base.y,
    base.z + (positionOffset?.z ?? 0),
  )
  return computeWorldBoundingBox(geometry, rotation, _placement)
}

function getBinWorldBox(widthMm, depthMm, heightMm) {
  _binBox.min.set(-widthMm / 2, 0, -depthMm / 2)
  _binBox.max.set(widthMm / 2, heightMm, depthMm / 2)
  return _binBox
}

function FitCameraToModel({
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
    _worldBox.copy(
      getModelWorldBox(geometry, rotation, positionOffset, binPreview),
    )

    if (binPreview?.visible) {
      _worldBox.union(
        getBinWorldBox(
          binPreview.widthMm,
          binPreview.depthMm,
          binPreview.heightMm,
        ),
      )
    }

    _worldBox.getCenter(_center)
    _worldBox.getSize(_size)

    const radius = Math.max(_size.x, _size.y, _size.z) * 0.5
    const safeRadius =
      Number.isFinite(radius) && radius > 0 ? radius : 1
    const verticalFov = (camera.fov * Math.PI) / 180
    const distance =
      (safeRadius / Math.sin(verticalFov / 2)) * FIT_MARGIN

    controls.target.copy(_center)
    camera.position
      .copy(_center)
      .add(
        _fitOffset.copy(DEFAULT_VIEW_DIRECTION).multiplyScalar(distance),
      )

    camera.near = Math.max(0.01, distance / 200)
    camera.far = Math.max(200, distance * 25)
    camera.updateProjectionMatrix()

    controls.minDistance = Math.max(0.5, safeRadius * 0.2)
    controls.maxDistance = Math.max(35, distance * 4)
    controls.update()
    invalidate()
  }, [
    geometry,
    autoOrientation,
    userRotation,
    fitKey,
    binPreview?.visible,
    binPreview?.widthMm,
    binPreview?.depthMm,
    binPreview?.heightMm,
    controls,
    camera,
    invalidate,
  ])

  return null
}

export default memo(FitCameraToModel)
