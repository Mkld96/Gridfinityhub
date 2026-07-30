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
import { getContentGroupPivotOffset } from '../../lib/modelOrientation/pivotPlacement.js'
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
  transformSelected = false,
  onSelectTransform,
}) {
  const placementGroupRef = useRef(null)
  const basePlacementRef = useRef(new THREE.Vector3())
  const transformControlsRef = useRef(null)
  const positionOffsetRef = useRef(positionOffset)
  const dragSessionRef = useRef(null)
  const [transformTarget, setTransformTarget] = useState(null)
  const orbitControls = useThree((state) => state.controls)

  positionOffsetRef.current = positionOffset

  const handlePlacementGroupRef = useCallback((node) => {
    placementGroupRef.current = node
    setTransformTarget(node)
  }, [])

  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#6b9bd1',
        metalness: 0.1,
        roughness: 0.55,
      }),
    [modelId],
  )

  useEffect(() => {
    return () => {
      disposeMeshMaterial(material)
    }
  }, [material])

  const rotation = useMemo(
    () => getCombinedRotation(autoOrientation, userRotation),
    [autoOrientation, userRotation],
  )

  const contentGroupPivot = useMemo(
    () => getContentGroupPivotOffset(geometry, rotation),
    [geometry, rotation, modelId],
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

  const displayPlacementPosition = useMemo(
    () => [
      basePosition.x + (positionOffset.x ?? 0),
      basePosition.y,
      basePosition.z + (positionOffset.z ?? 0),
    ],
    [basePosition, positionOffset.x, positionOffset.z],
  )

  useLayoutEffect(() => {
    if (dragSessionRef.current) {
      return
    }

    const group = placementGroupRef.current
    if (!group) {
      return
    }
    group.position.set(
      displayPlacementPosition[0],
      displayPlacementPosition[1],
      displayPlacementPosition[2],
    )
  }, [displayPlacementPosition])

  const syncHorizontalFromControls = useCallback(
    (commitToReact = true) => {
      const group = placementGroupRef.current
      if (!group) {
        return
      }

      const base = basePlacementRef.current
      group.position.y = base.y

      const nextOffset = (() => {
        const raw = {
          x: group.position.x - base.x,
          y: 0,
          z: group.position.z - base.z,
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
          basePosition,
          binPreview: binPlacement,
          previewClearanceMm: binPlacement?.previewClearanceMm ?? 0,
        })
      })()

      group.position.set(
        base.x + nextOffset.x,
        base.y,
        base.z + nextOffset.z,
      )

      if (commitToReact && onHorizontalOffsetChange) {
        onHorizontalOffsetChange(nextOffset)
      }
    },
    [
      geometry,
      rotation,
      basePosition,
      binPlacement,
      onHorizontalOffsetChange,
    ],
  )

  const syncVerticalRecessFromControls = useCallback(
    (commitToReact = true) => {
      const group = placementGroupRef.current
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

      group.position.set(session.startX, placementY, session.startZ)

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

      const group = placementGroupRef.current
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
    transformTarget,
    binPlacement,
    commitTransformDrag,
    geometry,
    rotation,
  ])

  const handleModelPointerDown = useCallback(
    (event) => {
      event.stopPropagation()
      onSelectTransform?.()
    },
    [onSelectTransform],
  )

  const showVerticalAxis = Boolean(binPlacement)

  return (
    <>
      <group ref={handlePlacementGroupRef} name="placementGroup">
        <group
          name="contentGroup"
          position={contentGroupPivot}
          quaternion={rotation}
        >
          <mesh
            geometry={geometry}
            material={material}
            onPointerDown={handleModelPointerDown}
          />
        </group>
      </group>
      {transformSelected && transformTarget ? (
        <TransformControls
          ref={transformControlsRef}
          key={`transform-${modelId}`}
          object={transformTarget}
          mode="translate"
          showX
          showY={showVerticalAxis}
          showZ
          size={0.65}
          onObjectChange={handleTransformObjectChange}
        />
      ) : null}
    </>
  )
}

export default memo(UploadedModel)
