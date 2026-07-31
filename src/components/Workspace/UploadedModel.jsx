import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  memo,
} from 'react'
import { TransformControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getCombinedRotation } from '../../lib/modelOrientation/modelView.js'
import { disposeMeshMaterial } from '../../lib/modelOrientation/disposeModelResources.js'
import { resolveModelPlacement } from '../../lib/modelOrientation/resolveModelPlacement.js'
import {
  clampHorizontalPositionOffset,
  getHorizontalOffsetClampLimits,
} from '../../lib/gridfinity/previewPlacementBounds.js'
import {
  computeObjectDisplayCenterLocal,
  getContentGroupPivotOffset,
} from '../../lib/modelOrientation/pivotPlacement.js'
import {
  computeObjectWorldMaxDimensionMm,
  computeTransformGizmoSize,
  logTransformGizmoDiagnostics,
} from '../../lib/modelOrientation/objectGizmoSizing.js'
import {
  createObjectGuideEdgesGeometry,
  createObjectGuideMaterial,
  createObjectGuideWireframeMaterial,
} from '../../lib/modelOrientation/objectGuideMaterial.js'
import { clampPreviewObjectRecessMm } from '../../lib/gridfinity/previewObjectRecess.js'
import { computePlacementGroupYFromRecessMm } from '../../lib/gridfinity/centerInBin.js'

function UploadedModel({
  modelId,
  geometry,
  autoOrientation,
  userRotation,
  positionOffset = { x: 0, y: 0, z: 0 },
  binPlacement,
  onHorizontalOffsetChange,
  onObjectRecessChange,
  isSelected = false,
  guideVisible = true,
  onSelect,
}) {
  const objectPlacementGroupRef = useRef(null)
  const [placementTarget, setPlacementTarget] = useState(null)
  const basePlacementRef = useRef(new THREE.Vector3())
  const displayCenterLocalRef = useRef(new THREE.Vector3())
  const transformControlsRef = useRef(null)
  const positionOffsetRef = useRef(positionOffset)
  const dragSessionRef = useRef(null)
  const orbitControls = useThree((state) => state.controls)

  positionOffsetRef.current = positionOffset

  const handleObjectPlacementGroupRef = useCallback((node) => {
    objectPlacementGroupRef.current = node
    setPlacementTarget(node ?? null)
  }, [])

  const material = useMemo(
    () => createObjectGuideMaterial({ selected: isSelected }),
    [modelId, isSelected],
  )

  const wireframeMaterial = useMemo(
    () => createObjectGuideWireframeMaterial({ selected: isSelected }),
    [modelId, isSelected],
  )

  const edgesGeometry = useMemo(
    () => createObjectGuideEdgesGeometry(geometry),
    [geometry, modelId],
  )

  useEffect(() => {
    return () => {
      disposeMeshMaterial(material)
      wireframeMaterial.dispose()
      edgesGeometry.dispose()
    }
  }, [material, wireframeMaterial, edgesGeometry])

  const rotation = useMemo(
    () => getCombinedRotation(autoOrientation, userRotation),
    [autoOrientation, userRotation],
  )

  const contentGroupPivot = useMemo(
    () => getContentGroupPivotOffset(geometry, rotation),
    [geometry, rotation, modelId],
  )

  const displayCenterLocal = useMemo(() => {
    const center = computeObjectDisplayCenterLocal(
      geometry,
      rotation,
      contentGroupPivot,
    )
    displayCenterLocalRef.current.copy(center)
    return center
  }, [geometry, rotation, contentGroupPivot, modelId])

  const centeredContentPivot = useMemo(
    () => contentGroupPivot.clone().sub(displayCenterLocal),
    [contentGroupPivot, displayCenterLocal],
  )

  const placementOptions = useMemo(() => {
    if (!binPlacement) {
      return null
    }
    return {
      baseHeightMm: binPlacement.baseHeightMm,
      wallHeightMm: binPlacement.wallHeightMm,
      objectHeightMm: binPlacement.objectHeightMm,
      previewClearanceMm: binPlacement.previewClearanceMm,
    }
  }, [binPlacement])

  const recessClampOptions = useMemo(() => {
    if (!placementOptions) {
      return null
    }
    return {
      objectHeightMm: placementOptions.objectHeightMm,
      binTopY:
        placementOptions.baseHeightMm + placementOptions.wallHeightMm,
      binFloorY: placementOptions.baseHeightMm,
      geometry,
      quaternion: rotation,
      previewClearanceMm: placementOptions.previewClearanceMm,
    }
  }, [placementOptions, geometry, rotation])

  const basePosition = useMemo(
    () => resolveModelPlacement(geometry, rotation, binPlacement),
    [geometry, rotation, binPlacement],
  )

  useLayoutEffect(() => {
    basePlacementRef.current.copy(basePosition)
  }, [basePosition])

  const centeredPlacementPosition = useMemo(() => {
    return new THREE.Vector3(
      basePosition.x + (positionOffset.x ?? 0) + displayCenterLocal.x,
      basePosition.y + displayCenterLocal.y,
      basePosition.z + (positionOffset.z ?? 0) + displayCenterLocal.z,
    )
  }, [
    basePosition,
    positionOffset.x,
    positionOffset.z,
    displayCenterLocal,
  ])

  const gizmoSize = useMemo(() => {
    const floorPlacement = new THREE.Vector3(
      basePosition.x + (positionOffset.x ?? 0),
      basePosition.y,
      basePosition.z + (positionOffset.z ?? 0),
    )
    const maxDimensionMm = computeObjectWorldMaxDimensionMm(
      geometry,
      rotation,
      contentGroupPivot,
      floorPlacement,
    )
    return computeTransformGizmoSize(maxDimensionMm)
  }, [
    geometry,
    rotation,
    contentGroupPivot,
    basePosition,
    positionOffset.x,
    positionOffset.z,
    modelId,
  ])

  const shouldShowGizmo = Boolean(placementTarget) && isSelected

  const handleGuidePointerDown = useCallback(
    (event) => {
      event.stopPropagation()
      onSelect?.()
    },
    [onSelect],
  )

  useLayoutEffect(() => {
    if (dragSessionRef.current) {
      return
    }

    const group = objectPlacementGroupRef.current
    if (!group) {
      return
    }

    group.position.copy(centeredPlacementPosition)
    group.scale.set(1, 1, 1)
    group.visible = true
  }, [centeredPlacementPosition])

  useEffect(() => {
    if (!shouldShowGizmo) {
      return
    }

    const floorPlacement = new THREE.Vector3(
      basePosition.x + (positionOffset.x ?? 0),
      basePosition.y,
      basePosition.z + (positionOffset.z ?? 0),
    )
    const maxDimensionMm = computeObjectWorldMaxDimensionMm(
      geometry,
      rotation,
      contentGroupPivot,
      floorPlacement,
    )

    logTransformGizmoDiagnostics({
      target: placementTarget,
      maxDimensionMm,
      gizmoSize,
      mode: 'translate',
    })
  }, [
    shouldShowGizmo,
    placementTarget,
    gizmoSize,
    geometry,
    rotation,
    contentGroupPivot,
    basePosition,
    positionOffset.x,
    positionOffset.z,
  ])

  const getCenteredBasePosition = useCallback(() => {
    return basePlacementRef.current
      .clone()
      .add(displayCenterLocalRef.current)
  }, [])

  const syncHorizontalFromControls = useCallback(
    (commitToReact = true) => {
      const group = objectPlacementGroupRef.current
      if (!group) {
        return
      }

      const centerBase = getCenteredBasePosition()
      group.position.y = centerBase.y

      const nextOffset = (() => {
        const raw = {
          x: group.position.x - centerBase.x,
          y: 0,
          z: group.position.z - centerBase.z,
        }
        const limits = dragSessionRef.current?.horizontalClampLimits
        if (!commitToReact && limits) {
          return {
            x: Math.min(
              limits.maxOffsetX,
              Math.max(limits.minOffsetX, raw.x),
            ),
            y: 0,
            z: Math.min(
              limits.maxOffsetZ,
              Math.max(limits.minOffsetZ, raw.z),
            ),
          }
        }
        return clampHorizontalPositionOffset(raw, {
          geometry,
          quaternion: rotation,
          basePosition: basePlacementRef.current,
          binPreview: binPlacement,
          previewClearanceMm: binPlacement?.previewClearanceMm ?? 0,
        })
      })()

      group.position.set(
        centerBase.x + nextOffset.x,
        centerBase.y,
        centerBase.z + nextOffset.z,
      )

      if (commitToReact && onHorizontalOffsetChange) {
        onHorizontalOffsetChange(nextOffset)
      }
    },
    [
      geometry,
      rotation,
      binPlacement,
      getCenteredBasePosition,
      onHorizontalOffsetChange,
    ],
  )

  const syncVerticalRecessFromControls = useCallback(
    (commitToReact = true) => {
      const group = objectPlacementGroupRef.current
      const session = dragSessionRef.current
      if (
        !group ||
        !session ||
        session.axis !== 'Y' ||
        !placementOptions ||
        !recessClampOptions
      ) {
        return
      }

      const deltaY = group.position.y - session.startY
      const nextRecessMm = clampPreviewObjectRecessMm(
        session.startRecessMm - deltaY,
        recessClampOptions,
      )
      const placementY = computePlacementGroupYFromRecessMm(
        geometry,
        rotation,
        placementOptions,
        nextRecessMm,
      )
      const centeredY =
        placementY + displayCenterLocalRef.current.y

      group.position.set(session.startX, centeredY, session.startZ)

      if (
        commitToReact &&
        onObjectRecessChange &&
        Math.abs(nextRecessMm - (binPlacement?.objectRecessMm ?? 0)) >= 0.001
      ) {
        onObjectRecessChange(nextRecessMm)
      }
    },
    [
      geometry,
      rotation,
      placementOptions,
      recessClampOptions,
      binPlacement?.objectRecessMm,
      onObjectRecessChange,
    ],
  )

  const commitTransformDrag = useCallback(() => {
    const session = dragSessionRef.current
    if (!session) {
      return
    }

    if (session.axis === 'Y') {
      syncVerticalRecessFromControls(true)
      return
    }

    if (session.axis === 'X' || session.axis === 'Z') {
      syncHorizontalFromControls(true)
    }
  }, [syncHorizontalFromControls, syncVerticalRecessFromControls])

  const handleTransformObjectChange = useCallback(() => {
    if (!dragSessionRef.current) {
      return
    }

    const axis = dragSessionRef.current.axis
    if (axis === 'Y') {
      syncVerticalRecessFromControls(false)
      return
    }

    if (axis === 'X' || axis === 'Z') {
      syncHorizontalFromControls(false)
    }
  }, [syncHorizontalFromControls, syncVerticalRecessFromControls])

  useEffect(() => {
    const transformControls = transformControlsRef.current
    if (!transformControls || !orbitControls) {
      return
    }

    const onDraggingChanged = (event) => {
      orbitControls.enabled = !event.value

      const group = objectPlacementGroupRef.current
      if (event.value && group) {
        const offset = positionOffsetRef.current ?? { x: 0, y: 0, z: 0 }
        dragSessionRef.current = {
          axis: transformControls.axis,
          startX: group.position.x,
          startZ: group.position.z,
          startY: group.position.y,
          startOffsetX: offset.x ?? 0,
          startOffsetZ: offset.z ?? 0,
          startRecessMm: binPlacement?.objectRecessMm ?? 0,
          horizontalClampLimits:
            transformControls.axis === 'X' || transformControls.axis === 'Z'
              ? getHorizontalOffsetClampLimits({
                  geometry,
                  quaternion: rotation,
                  basePosition: basePlacementRef.current,
                  binPreview: binPlacement,
                  previewClearanceMm: binPlacement?.previewClearanceMm ?? 0,
                })
              : null,
        }
        return
      }

      if (!event.value) {
        commitTransformDrag()
      }
      dragSessionRef.current = null
    }

    transformControls.addEventListener('dragging-changed', onDraggingChanged)
    return () => {
      transformControls.removeEventListener('dragging-changed', onDraggingChanged)
    }
  }, [
    orbitControls,
    placementTarget,
    binPlacement,
    commitTransformDrag,
    geometry,
    rotation,
  ])

  const showVerticalAxis = Boolean(binPlacement)

  if (!guideVisible) {
    return null
  }

  return (
    <>
      <group
        ref={handleObjectPlacementGroupRef}
        name="objectPlacementGroup"
      >
        <group
          name="contentGroup"
          position={centeredContentPivot}
          quaternion={rotation}
        >
          <mesh
            geometry={geometry}
            material={material}
            renderOrder={1}
            onPointerDown={handleGuidePointerDown}
          />
          <lineSegments
            geometry={edgesGeometry}
            material={wireframeMaterial}
            renderOrder={2}
          />
        </group>
      </group>
      {shouldShowGizmo ? (
        <TransformControls
          ref={transformControlsRef}
          key={`transform-${modelId}`}
          object={placementTarget}
          mode="translate"
          space="world"
          showX
          showY={showVerticalAxis}
          showZ
          size={gizmoSize}
          onObjectChange={handleTransformObjectChange}
        />
      ) : null}
    </>
  )
}

export default memo(UploadedModel)
