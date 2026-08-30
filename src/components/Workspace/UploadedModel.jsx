import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, memo } from 'react'
import { TransformControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getCombinedRotation } from '../../lib/modelOrientation/modelView.js'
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
  getObjectGuideMaterial,
  getObjectGuideWireframeMaterial,
  OBJECT_GUIDE_RENDER_ORDER,
  OBJECT_GUIDE_WIREFRAME_RENDER_ORDER,
} from '../../lib/modelOrientation/objectGuideMaterial.js'
import { clampPreviewObjectRecessMm } from '../../lib/gridfinity/previewObjectRecess.js'
import { computePlacementGroupYFromRecessMm } from '../../lib/gridfinity/centerInBin.js'
import { setTransformDragging } from '../../lib/workspace/editorInteraction.js'
import {
  logPointerRoutingDiagnostics,
  raycastGuideMesh,
  shouldIgnoreGuideSelection,
} from '../../lib/workspace/guidePointerRaycast.js'
import {
  registerGuideMesh,
  unregisterGuideMesh,
} from '../../lib/workspace/guideMeshRegistry.js'
import { getPointerRouting } from '../../lib/workspace/pointerRoutingState.js'
import {
  registerObjectGroup,
  unregisterObjectGroup,
} from '../../lib/workspace/objectGroupRegistry.js'
import {
  setActiveTransformControls,
  getActiveTransformControls,
  getActiveSelectedObjectId,
  setGizmoPointerActive,
} from '../../lib/workspace/transformControlsRegistry.js'
import { resetTransformInteraction } from '../../lib/workspace/transformInteraction.js'
import { refreshGizmoScreenHitAreas } from '../../lib/workspace/gizmoScreenHitRefresh.js'
import { logGizmoTargetIdentity } from '../../lib/workspace/gizmoScreenHitAreas.js'
import { resolveDisplayGeometry } from '../../lib/modelOrientation/displayGeometryCache.js'
import {
  getOrCreateClosedDisplayCutoutProxy,
  logDisplayGuideDiagnostics,
} from '../../lib/booleanCutout/displayCutterGeometry.js'
import { logInstantCutoutMaskUnavailable, logInstantCutoutObjectProxyReport } from '../../lib/booleanCutout/instantCutoutMaterials.js'
import { shouldRenderInstantCutoutForObject } from '../../lib/booleanCutout/instantCutoutPolicy.js'
import InstantCutoutMeshes from './InstantCutoutMeshes.jsx'
import { diagnosticsEnabled } from '../../lib/diagnostics/gridfinityDiagnostics.js'
import { recordDragStateCommit } from '../../lib/performance/editorRenderPerf.js'
import { getObjectGroup } from '../../lib/workspace/objectGroupRegistry.js'
import { computeObjectWorldBounds } from '../../lib/cutoutObjects/objectWorldBounds.js'
import {
  buildDragSnapGuides,
  clearLiveAlignmentGuides,
  findBestDragSnap,
  setLiveAlignmentGuides,
} from '../../lib/cutoutObjects/alignmentSnap.js'
import { applyingHistoryTransformRef } from '../../lib/project/applyingHistoryTransform.js'

function noopRaycast() {}

function UploadedModel({
  modelId,
  geometry,
  meshRevision = 0,
  viewRevision = 0,
  assetId = null,
  autoOrientation,
  userRotation,
  positionOffset = { x: 0, y: 0, z: 0 },
  binPlacement,
  onHorizontalOffsetChange,
  onObjectRecessChange,
  onPatchObjectPositions,
  onTransformTransactionStart,
  onTransformDragCommit,
  isSelected = false,
  isMultiSelected = false,
  selectedObjectIds = [],
  sceneObjects = [],
  sharedBinPlacement = null,
  snapAlignmentEnabled = true,
  moveSelectionTogether = false,
  guideVisible = true,
  cutoutEnabled = true,
  showInstantCutouts = false,
  isMultiObjectEditor = false,
  objectScale = null,
  modelName = null,
  onInstantPreviewStatusChange = null,
  exactCutterRefreshKey = 0,
}) {
  const objectPlacementGroupRef = useRef(null)
  const registeredPlacementGroupRef = useRef(null)
  const [placementTarget, setPlacementTarget] = useState(null)
  const basePlacementRef = useRef(new THREE.Vector3())
  const displayCenterLocalRef = useRef(new THREE.Vector3())
  const transformControlsRef = useRef(null)
  const positionOffsetRef = useRef(positionOffset)
  const dragSessionRef = useRef(null)
  const activeSnapRef = useRef(null)
  const altKeyRef = useRef(false)
  const snapAlignmentEnabledRef = useRef(snapAlignmentEnabled)
  const moveSelectionTogetherRef = useRef(moveSelectionTogether)
  const selectedObjectIdsRef = useRef(selectedObjectIds)
  const sceneObjectsRef = useRef(sceneObjects)
  const sharedBinPlacementRef = useRef(sharedBinPlacement)
  const orbitControls = useThree((state) => state.controls)

  positionOffsetRef.current = positionOffset
  snapAlignmentEnabledRef.current = snapAlignmentEnabled
  moveSelectionTogetherRef.current = moveSelectionTogether
  selectedObjectIdsRef.current = selectedObjectIds
  sceneObjectsRef.current = sceneObjects
  sharedBinPlacementRef.current = sharedBinPlacement

  const guideSelected = isSelected || isMultiSelected

  useEffect(() => {
    if (!diagnosticsEnabled) {
      return undefined
    }
    console.info('[uploaded-model] mount', { modelId })
    return () => {
      console.info('[uploaded-model] unmount', { modelId, reason: 'component-unmount' })
    }
  }, [modelId])

  const displayEntry = useMemo(
    () => resolveDisplayGeometry(modelId, geometry, meshRevision, assetId),
    [modelId, geometry, meshRevision, assetId],
  )
  const displayGeometry = displayEntry.geometry
  const skipGuideEdges = displayEntry.skipGuideEdges

  const edgesGeometry = useMemo(() => {
    if (skipGuideEdges) {
      return null
    }
    return createObjectGuideEdgesGeometry(displayGeometry ?? geometry)
  }, [skipGuideEdges, displayGeometry, geometry])

  useEffect(() => {
    logDisplayGuideDiagnostics({
      modelId,
      assetId,
      doubleSided: false,
    })
  }, [modelId, assetId, meshRevision])

  const material = useMemo(
    () =>
      getObjectGuideMaterial({
        selected: guideSelected,
        enabled: cutoutEnabled,
      }),
    [guideSelected, cutoutEnabled],
  )

  const wireframeMaterial = useMemo(
    () =>
      getObjectGuideWireframeMaterial({
        selected: guideSelected,
        enabled: cutoutEnabled,
      }),
    [guideSelected, cutoutEnabled],
  )

  useEffect(() => {
    return () => {
      edgesGeometry?.dispose()
    }
  }, [edgesGeometry])

  const handleObjectPlacementGroupRef = useCallback(
    (node) => {
      if (node) {
        objectPlacementGroupRef.current = node
        registeredPlacementGroupRef.current = node
        registerObjectGroup(modelId, node, { reason: 'placement-group-ref' })
        setPlacementTarget((current) => (current === node ? current : node))
        return
      }

      const registeredGroup = registeredPlacementGroupRef.current
      if (
        unregisterObjectGroup(modelId, registeredGroup, {
          reason: 'placement-group-ref-null',
        })
      ) {
        registeredPlacementGroupRef.current = null
        if (objectPlacementGroupRef.current === registeredGroup) {
          objectPlacementGroupRef.current = null
        }
        setPlacementTarget((current) => (current === registeredGroup ? null : current))
      }
    },
    [modelId],
  )

  useEffect(() => {
    return () => {
      const registeredGroup = registeredPlacementGroupRef.current
      unregisterObjectGroup(modelId, registeredGroup, {
        reason: 'placement-group-unmount',
      })
      registeredPlacementGroupRef.current = null
    }
  }, [modelId])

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

  const renderInstantCutout = shouldRenderInstantCutoutForObject({
    isMultiObjectEditor,
    showInstantCutouts,
    cutoutEnabled,
  })

  const [closedDisplayProxy, setClosedDisplayProxy] = useState(null)

  useEffect(() => {
    if (!isMultiObjectEditor) {
      return undefined
    }

    if (!renderInstantCutout) {
      setClosedDisplayProxy(null)
      onInstantPreviewStatusChange?.(modelId, {
        unavailable: true,
        source: null,
        warning: null,
      })
      return undefined
    }

    let cancelled = false
    const frameId = requestAnimationFrame(() => {
      const entry = getOrCreateClosedDisplayCutoutProxy({
        geometry,
        rotation,
        modelId,
        viewRevision,
        scale: objectScale,
        clearanceMm: binPlacement?.previewClearanceMm ?? 0,
        assetId,
        modelName,
      })

      if (cancelled) {
        return
      }

      setClosedDisplayProxy(entry)
      onInstantPreviewStatusChange?.(modelId, {
        unavailable: Boolean(entry?.unavailable),
        warning: entry?.warning ?? null,
        source: entry?.displayProxySource ?? entry?.source ?? null,
        exactCutterStatus: entry?.exactCutterStatus ?? 'not-requested',
        displayProxyStatus: entry?.displayProxyStatus ?? (entry?.unavailable ? 'failed' : 'ready'),
        displayProxySource: entry?.displayProxySource ?? entry?.source ?? null,
        displayProxyTriangleCount: entry?.proxyTriangleCount ?? entry?.triangleCount ?? 0,
      })
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(frameId)
    }
  }, [
    isMultiObjectEditor,
    renderInstantCutout,
    geometry,
    rotation,
    modelId,
    viewRevision,
    objectScale,
    assetId,
    modelName,
    binPlacement?.previewClearanceMm,
    onInstantPreviewStatusChange,
  ])

  useEffect(() => {
    if (isMultiObjectEditor) {
      return undefined
    }
    setClosedDisplayProxy(null)
    return undefined
  }, [isMultiObjectEditor, modelId])

  useEffect(() => {
    if (!renderInstantCutout || !closedDisplayProxy?.unavailable) {
      return
    }
    logInstantCutoutMaskUnavailable({
      objectId: modelId,
      reason: closedDisplayProxy.warning ?? 'closed-proxy-unavailable',
    })
  }, [renderInstantCutout, closedDisplayProxy, modelId])

  const showInstantCutoutMeshes = renderInstantCutout

  const hasInstantCutoutMaskGeometry =
    closedDisplayProxy &&
    !closedDisplayProxy.unavailable &&
    Boolean(closedDisplayProxy.geometry)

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

  const renderGuide = guideVisible
  const renderPlacementGroup =
    renderGuide || showInstantCutoutMeshes || shouldShowGizmo

  const guideMeshRef = useRef(null)
  const registeredGuideMeshRef = useRef(null)

  const handleGuideMeshRef = useCallback(
    (node) => {
      guideMeshRef.current = node

      if (node) {
        registeredGuideMeshRef.current = node
        registerGuideMesh(modelId, node, { reason: 'guide-mesh-ref' })
        return
      }

      const registeredMesh = registeredGuideMeshRef.current
      if (
        unregisterGuideMesh(modelId, registeredMesh, {
          reason: 'guide-mesh-ref-null',
        })
      ) {
        registeredGuideMeshRef.current = null
      }
    },
    [modelId],
  )

  const loggedProxyReportRef = useRef(null)

  useLayoutEffect(() => {
    if (!hasInstantCutoutMaskGeometry) {
      return
    }

    const guideGeometry = displayGeometry ?? geometry
    const reportKey = `${closedDisplayProxy.geometry?.uuid ?? 'none'}:${guideGeometry?.uuid ?? 'none'}`
    if (loggedProxyReportRef.current === reportKey) {
      return
    }
    loggedProxyReportRef.current = reportKey

    const guideMesh = guideMeshRef.current
    const placementGroup = objectPlacementGroupRef.current
    const maskMesh = placementGroup?.getObjectByName?.('instant-cutout-mask-back')
    const guideWorldPosition = new THREE.Vector3()
    const maskWorldPosition = new THREE.Vector3()

    guideMesh?.getWorldPosition(guideWorldPosition)
    maskMesh?.getWorldPosition(maskWorldPosition)

    logInstantCutoutObjectProxyReport({
      objectId: modelId,
      guideAvailable: Boolean(guideGeometry),
      exactCutterStatus: closedDisplayProxy.exactCutterStatus ?? 'not-requested',
      displayProxyStatus: closedDisplayProxy.displayProxyStatus ?? 'ready',
      displayProxySource:
        closedDisplayProxy.displayProxySource ??
        closedDisplayProxy.source ??
        'unavailable',
      sourceTriangleCount: closedDisplayProxy.sourceTriangleCount ?? 0,
      proxyTriangleCount:
        closedDisplayProxy.proxyTriangleCount ??
        closedDisplayProxy.triangleCount ??
        0,
      boundaryLoopCount: closedDisplayProxy.boundaryLoopCount ?? 0,
      buildMs: closedDisplayProxy.buildMs ?? 0,
      guideGeometryUuid: guideGeometry?.uuid ?? null,
      closedProxyGeometryUuid: closedDisplayProxy.geometry?.uuid ?? null,
      parentUuid: placementGroup?.uuid ?? null,
      guideWorldPosition: [
        Number(guideWorldPosition.x.toFixed(3)),
        Number(guideWorldPosition.y.toFixed(3)),
        Number(guideWorldPosition.z.toFixed(3)),
      ],
      maskWorldPosition: [
        Number(maskWorldPosition.x.toFixed(3)),
        Number(maskWorldPosition.y.toFixed(3)),
        Number(maskWorldPosition.z.toFixed(3)),
      ],
    })
  }, [
    hasInstantCutoutMaskGeometry,
    closedDisplayProxy,
    displayGeometry,
    geometry,
    modelId,
  ])

  useEffect(() => {
    return () => {
      const registeredMesh = registeredGuideMeshRef.current
      unregisterGuideMesh(modelId, registeredMesh, {
        reason: 'guide-mesh-unmount',
      })
      registeredGuideMeshRef.current = null
      guideMeshRef.current = null
    }
  }, [modelId])

  const handleGuideRaycast = useCallback(
    (raycaster, intersects) => {
      const mesh = guideMeshRef.current
      if (!mesh) {
        return
      }
      raycastGuideMesh(mesh, modelId, raycaster, intersects)
    },
    [modelId],
  )

  const handleGuidePointerDown = useCallback(
    (event) => {
      const pointerId = event.pointerId
      const routing = getPointerRouting(pointerId)

      if (shouldIgnoreGuideSelection(pointerId)) {
        return
      }

      if (routing?.owner === 'gizmo') {
        return
      }

      if (routing?.owner === 'guide' && routing.guideObjectId === modelId) {
        event.stopPropagation()
      }
    },
    [modelId],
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
        return null
      }

      const centerBase = getCenteredBasePosition()
      group.position.y = centerBase.y

      let nextOffset = (() => {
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

      const bypassSnap = altKeyRef.current

      if (
        !commitToReact &&
        snapAlignmentEnabledRef.current &&
        !bypassSnap &&
        sharedBinPlacementRef.current
      ) {
        const movingObject = {
          id: modelId,
          geometry,
          autoOrientation,
          userRotation,
          recessMm: binPlacement?.objectRecessMm ?? 0,
          position: {
            x: nextOffset.x,
            z: nextOffset.z,
          },
        }
        const movingBounds = computeObjectWorldBounds(
          movingObject,
          {
            ...sharedBinPlacementRef.current,
            objectRecessMm: movingObject.recessMm,
          },
        )
        const otherBounds = (sceneObjectsRef.current ?? [])
          .filter(
            (entry) =>
              entry.object.id !== modelId && entry.cutoutEnabled !== false,
          )
          .map((entry) =>
            computeObjectWorldBounds(entry.object, {
              ...sharedBinPlacementRef.current,
              objectRecessMm: entry.object.recessMm,
            }),
          )
          .filter(Boolean)

        const snap = findBestDragSnap({
          movingBounds,
          otherBoundsList: otherBounds,
          axes: ['x', 'z'],
          activeSnap: activeSnapRef.current,
        })

        if (snap) {
          activeSnapRef.current = snap
          if (snap.axis === 'x') {
            nextOffset = { ...nextOffset, x: nextOffset.x + snap.delta }
          } else if (snap.axis === 'z') {
            nextOffset = { ...nextOffset, z: nextOffset.z + snap.delta }
          } else if (snap.axis === 'y') {
            // Y snapping is handled through recess controls, not horizontal offset.
          }
          const guides = buildDragSnapGuides({
            movingBounds,
            otherBoundsList: otherBounds,
            snap,
          })
          setLiveAlignmentGuides(guides)
        } else {
          activeSnapRef.current = null
          clearLiveAlignmentGuides()
        }
      } else if (!commitToReact) {
        activeSnapRef.current = null
        clearLiveAlignmentGuides()
      }

      group.position.set(
        centerBase.x + nextOffset.x,
        centerBase.y,
        centerBase.z + nextOffset.z,
      )

      const session = dragSessionRef.current
      if (
        !commitToReact &&
        session &&
        moveSelectionTogetherRef.current &&
        session.groupStarts
      ) {
        const deltaX = nextOffset.x - session.startOffsetX
        const deltaZ = nextOffset.z - session.startOffsetZ
        for (const [otherId, start] of Object.entries(session.groupStarts)) {
          if (otherId === modelId) {
            continue
          }
          const otherGroup = getObjectGroup(otherId)
          if (!otherGroup) {
            continue
          }
          otherGroup.position.x = start.x + deltaX
          otherGroup.position.z = start.z + deltaZ
        }
      }

      if (commitToReact) {
        clearLiveAlignmentGuides()
        activeSnapRef.current = null

        if (
          moveSelectionTogetherRef.current &&
          session?.groupStarts
        ) {
          const deltaX = nextOffset.x - session.startOffsetX
          const deltaZ = nextOffset.z - session.startOffsetZ
          const positionById = {
            [modelId]: nextOffset,
          }
          for (const [otherId, start] of Object.entries(session.groupStarts)) {
            if (otherId === modelId) {
              continue
            }
            positionById[otherId] = {
              x: start.offsetX + deltaX,
              z: start.offsetZ + deltaZ,
            }
          }
          return {
            type: 'positions',
            objectId: modelId,
            positionById,
          }
        }

        return {
          type: 'position',
          objectId: modelId,
          offset: nextOffset,
        }
      }

      return null
    },
    [
      autoOrientation,
      binPlacement,
      geometry,
      getCenteredBasePosition,
      modelId,
      rotation,
      userRotation,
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
        return null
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
        Math.abs(nextRecessMm - (binPlacement?.objectRecessMm ?? 0)) >= 0.001
      ) {
        return {
          type: 'recess',
          objectId: modelId,
          recessMm: nextRecessMm,
        }
      }

      return null
    },
    [
      geometry,
      rotation,
      placementOptions,
      recessClampOptions,
      binPlacement?.objectRecessMm,
      modelId,
    ],
  )

  const commitTransformDrag = useCallback(() => {
    const session = dragSessionRef.current
    if (!session) {
      return null
    }

    recordDragStateCommit()

    if (session.axis === 'Y') {
      return syncVerticalRecessFromControls(true)
    }

    if (session.axis === 'X' || session.axis === 'Z') {
      return syncHorizontalFromControls(true)
    }

    return null
  }, [syncHorizontalFromControls, syncVerticalRecessFromControls])

  const handleTransformObjectChange = useCallback(() => {
    if (applyingHistoryTransformRef.current || !dragSessionRef.current) {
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

  const orbitControlsRef = useRef(orbitControls)
  orbitControlsRef.current = orbitControls

  const commitTransformDragRef = useRef(commitTransformDrag)
  commitTransformDragRef.current = commitTransformDrag

  const onTransformTransactionStartRef = useRef(onTransformTransactionStart)
  onTransformTransactionStartRef.current = onTransformTransactionStart

  const onTransformDragCommitRef = useRef(onTransformDragCommit)
  onTransformDragCommitRef.current = onTransformDragCommit

  const binPlacementRef = useRef(binPlacement)
  binPlacementRef.current = binPlacement

  const geometryRef = useRef(geometry)
  geometryRef.current = geometry

  const rotationRef = useRef(rotation)
  rotationRef.current = rotation

  useLayoutEffect(() => {
    if (!shouldShowGizmo || !placementTarget) {
      return
    }

    const transformControls = transformControlsRef.current
    if (!transformControls) {
      return
    }

    placementTarget.updateMatrixWorld(true)
    transformControls.getHelper?.()?.updateMatrixWorld?.(true)
    setActiveTransformControls(transformControls, modelId)
    refreshGizmoScreenHitAreas(modelId)
    logGizmoTargetIdentity(modelId)

    if (import.meta.env?.DEV) {
      const group = getObjectGroup(modelId)
      console.info('[workspace-selection] transform-controls-attach', {
        previousTargetObjectId: getActiveSelectedObjectId(),
        requestedTargetObjectId: modelId,
        resolvedTargetUuid: placementTarget.uuid,
        transformControlsAttachedObjectUuid: transformControls.object?.uuid ?? null,
        transformControlsVisible:
          transformControls._root?.visible ?? transformControls.visible ?? null,
        transformControlsEnabled: transformControls.enabled ?? null,
        selectedObjectId: modelId,
        groupRefExists: Boolean(group),
        groupUuid: group?.uuid ?? null,
        groupVisible: group?.visible ?? null,
        groupWorldPosition: group
          ? [group.position.x, group.position.y, group.position.z]
          : null,
      })
    }
  }, [shouldShowGizmo, placementTarget, modelId, gizmoSize])

  useEffect(() => {
    const transformControls = transformControlsRef.current
    if (!transformControls || !shouldShowGizmo) {
      return
    }

    transformControls.renderOrder = 1000
    transformControls.traverse((child) => {
      child.renderOrder = 1000
      if (child.material) {
        child.material.depthTest = true
        child.material.depthWrite = false
      }
    })

    return () => {
      if (getActiveTransformControls() === transformControls) {
        setActiveTransformControls(null, null)
        refreshGizmoScreenHitAreas(null)
      }
    }
  }, [shouldShowGizmo, modelId])

  useEffect(() => {
    if (!shouldShowGizmo) {
      return
    }

    const onKeyDown = (event) => {
      if (event.key === 'Alt') {
        altKeyRef.current = true
      }
    }
    const onKeyUp = (event) => {
      if (event.key === 'Alt') {
        altKeyRef.current = false
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      altKeyRef.current = false
    }
  }, [shouldShowGizmo])

  useEffect(() => {
    if (!shouldShowGizmo) {
      return
    }

    const transformControls = transformControlsRef.current
    const orbitControls = orbitControlsRef.current
    if (!transformControls || !orbitControls) {
      return
    }

    const onDraggingChanged = (event) => {
      setTransformDragging(event.value)
      orbitControls.enabled = !event.value
      setGizmoPointerActive(event.value)

      logPointerRoutingDiagnostics({
        eventType: 'dragging-changed',
        gizmoPickerHit: true,
        gizmoAxis: transformControls.axis,
        guideHitObjectId: modelId,
        selectedObjectId: modelId,
        gizmoPointerActive: event.value,
        isTransformDragging: event.value,
      })

      const group = objectPlacementGroupRef.current
      if (event.value && group && !applyingHistoryTransformRef.current) {
        onTransformTransactionStartRef.current?.({ objectId: modelId })
        const offset = positionOffsetRef.current ?? { x: 0, y: 0, z: 0 }
        const currentBinPlacement = binPlacementRef.current
        const currentGeometry = geometryRef.current
        const currentRotation = rotationRef.current
        const groupStarts = {}
        if (moveSelectionTogetherRef.current) {
          for (const otherId of selectedObjectIdsRef.current ?? []) {
            const otherGroup = getObjectGroup(otherId)
            const otherEntry = (sceneObjectsRef.current ?? []).find(
              (entry) => entry.object.id === otherId,
            )
            if (!otherGroup) {
              continue
            }
            groupStarts[otherId] = {
              x: otherGroup.position.x,
              z: otherGroup.position.z,
              offsetX: otherEntry?.positionOffset?.x ?? 0,
              offsetZ: otherEntry?.positionOffset?.z ?? 0,
            }
          }
        }
        dragSessionRef.current = {
          axis: transformControls.axis,
          startX: group.position.x,
          startZ: group.position.z,
          startY: group.position.y,
          startOffsetX: offset.x ?? 0,
          startOffsetZ: offset.z ?? 0,
          startRecessMm: currentBinPlacement?.objectRecessMm ?? 0,
          groupStarts,
          horizontalClampLimits:
            transformControls.axis === 'X' || transformControls.axis === 'Z'
              ? getHorizontalOffsetClampLimits({
                  geometry: currentGeometry,
                  quaternion: currentRotation,
                  basePosition: basePlacementRef.current,
                  binPreview: currentBinPlacement,
                  previewClearanceMm:
                    currentBinPlacement?.previewClearanceMm ?? 0,
                })
              : null,
        }
        return
      }

      if (!event.value) {
        const patch = commitTransformDragRef.current()
        onTransformDragCommitRef.current?.(patch)
        clearLiveAlignmentGuides()
        activeSnapRef.current = null
      }
      dragSessionRef.current = null
    }

    const onGizmoMouseDown = () => {
      setGizmoPointerActive(true)
      logPointerRoutingDiagnostics({
        eventType: 'gizmo-mousedown',
        gizmoPickerHit: true,
        gizmoAxis: transformControls.axis,
        guideHitObjectId: modelId,
        selectedObjectId: modelId,
        gizmoPointerActive: true,
      })
    }

    const onGizmoMouseUp = () => {
      setGizmoPointerActive(false)
    }

    const onGizmoChange = () => {
      refreshGizmoScreenHitAreas(modelId)
    }

    transformControls.addEventListener('dragging-changed', onDraggingChanged)
    transformControls.addEventListener('mouseDown', onGizmoMouseDown)
    transformControls.addEventListener('mouseUp', onGizmoMouseUp)
    transformControls.addEventListener('change', onGizmoChange)
    return () => {
      transformControls.removeEventListener('dragging-changed', onDraggingChanged)
      transformControls.removeEventListener('mouseDown', onGizmoMouseDown)
      transformControls.removeEventListener('mouseUp', onGizmoMouseUp)
      transformControls.removeEventListener('change', onGizmoChange)
      dragSessionRef.current = null
      resetTransformInteraction({
        controls: orbitControls,
        reason: 'transform-controls-listener-cleanup',
      })
    }
  }, [shouldShowGizmo, modelId])

  const showVerticalAxis = Boolean(binPlacement)

  if (!renderPlacementGroup && !shouldShowGizmo) {
    return null
  }

  return (
    <>
      {renderPlacementGroup ? (
      <group
        ref={handleObjectPlacementGroupRef}
        name="objectPlacementGroup"
      >
        {showInstantCutoutMeshes ? (
          <group name="instant-cutout-mask-group" position={centeredContentPivot}>
            <InstantCutoutMeshes
              objectId={modelId}
              cutterGeometry={
                hasInstantCutoutMaskGeometry
                  ? closedDisplayProxy.geometry
                  : null
              }
            />
          </group>
        ) : null}
        {renderGuide ? (
        <group
          name="contentGroup"
          position={centeredContentPivot}
          quaternion={rotation}
        >
          <mesh
            ref={handleGuideMeshRef}
            name="object-guide-mesh"
            geometry={displayGeometry ?? geometry}
            material={material}
            renderOrder={OBJECT_GUIDE_RENDER_ORDER}
            raycast={handleGuideRaycast}
            onPointerDown={handleGuidePointerDown}
          />
          {edgesGeometry ? (
            <lineSegments
              geometry={edgesGeometry}
              material={wireframeMaterial}
              renderOrder={OBJECT_GUIDE_WIREFRAME_RENDER_ORDER}
              raycast={noopRaycast}
            />
          ) : null}
        </group>
        ) : null}
      </group>
      ) : null}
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
          renderOrder={1000}
        />
      ) : null}
    </>
  )
}

export default memo(UploadedModel)
