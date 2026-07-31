import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import TopBar from './components/TopBar/TopBar.jsx'
import LeftSidebar from './components/LeftSidebar/LeftSidebar.jsx'
import RightSidebar from './components/RightSidebar/RightSidebar.jsx'
import Workspace from './components/Workspace/Workspace.jsx'
import { resolveModelPlacement } from './lib/modelOrientation/resolveModelPlacement.js'
import { computePreviewBinSpec } from './lib/gridfinity/previewBinDimensions.js'
import { clampPreviewClearanceMm } from './lib/gridfinity/previewClearance.js'
import { clampHorizontalPositionOffset } from './lib/gridfinity/previewPlacementBounds.js'
import {
  DEFAULT_GRIDFINITY_SETTINGS,
  gridfinitySettingsFromModel,
  mergeGridfinitySettingsFromCutoutObjects,
  refreshPreviewPlacementFields,
} from './lib/gridfinity/gridfinitySettingsState.js'
import { clampGridCellCount } from './lib/gridfinity/gridCellCount.js'
import { disposeOwnedModelViewResources } from './lib/modelOrientation/disposeModelResources.js'
import { DEFAULT_EXTERIOR_FOOTPRINT_PROFILE } from './lib/gridfinity/blankBody/binExteriorFootprint.js'
import { DEFAULT_UNDERSIDE_HEIGHT_SCALE, DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION } from './lib/gridfinity/blankBody/undersideHeightScale.js'
import { DEFAULT_SLOPE_INSET_PER_SIDE_MM } from './lib/gridfinity/blankBody/undersideSlopeInset.js'
import { isGridfinityDevToolsEnabled } from './lib/gridfinity/gridfinityDevTools.js'
import { roundMillimetersForDisplay } from './lib/gridfinity/formatMillimeters.js'
import { useCutoutRegeneration } from './hooks/useCutoutRegeneration.js'
import { CutoutLifecycleState } from './lib/booleanCutout/cutoutRegenerationConstants.js'
import { perfMark } from './lib/performance/uploadCutoutPerf.js'
import {
  computeObjectBinPlacement,
  computeSharedBinPlacement,
  listObjectsOutsideBin,
  recommendGridfinitySizeFromObjects,
  computeCombinedDimensionsNumeric,
} from './lib/cutoutObjects/combinedObjectBounds.js'
import { computeInitialPositionForNewObject } from './lib/cutoutObjects/placementForNewObject.js'
import {
  createCutoutObjectFromLoad,
  cutoutObjectToModelView,
  getObjectRotation,
  getSelectedCutoutObject,
  removeCutoutObject,
  resetCutoutObjectRotation,
  rotateCutoutObject90,
  updateCutoutObject,
} from './lib/cutoutObjects/cutoutObjectState.js'
import './App.css'

const ZERO_OFFSET = { x: 0, y: 0, z: 0 }
const GRIDFINITY_DEV_TOOLS_ENABLED = isGridfinityDevToolsEnabled()

function App() {
  const [cutoutObjects, setCutoutObjects] = useState([])
  const [selectedObjectId, setSelectedObjectId] = useState(null)
  const [gridfinitySettings, setGridfinitySettings] = useState(
    DEFAULT_GRIDFINITY_SETTINGS,
  )
  const [cameraFitRevision, setCameraFitRevision] = useState(0)
  const [devUndersideStyle, setDevUndersideStyle] = useState('detailed')
  const [devExteriorFootprintProfile, setDevExteriorFootprintProfile] = useState(
    DEFAULT_EXTERIOR_FOOTPRINT_PROFILE,
  )
  const [devUndersideHeightScale, setDevUndersideHeightScale] = useState(
    DEFAULT_UNDERSIDE_HEIGHT_SCALE,
  )
  const [devUndersideVerticalDistribution, setDevUndersideVerticalDistribution] =
    useState(DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION.id)
  const [devSlopeInsetPerSide, setDevSlopeInsetPerSide] = useState(
    DEFAULT_SLOPE_INSET_PER_SIDE_MM,
  )
  const ownedObjectResourcesRef = useRef(new Map())
  const isInitializingUploadRef = useRef(false)

  const selectedObject = useMemo(
    () => getSelectedCutoutObject(cutoutObjects, selectedObjectId),
    [cutoutObjects, selectedObjectId],
  )

  const hasModel = cutoutObjects.length > 0

  const sharedBinPlacement = useMemo(
    () => computeSharedBinPlacement(cutoutObjects, gridfinitySettings),
    [
      cutoutObjects,
      gridfinitySettings.gridX,
      gridfinitySettings.gridY,
      gridfinitySettings.previewClearanceMm,
      gridfinitySettings.previewWallHeightMm,
      gridfinitySettings.previewObjectRecessMm,
    ],
  )

  const combinedRecommendation = useMemo(() => {
    if (!sharedBinPlacement || !cutoutObjects.length) {
      return null
    }
    return recommendGridfinitySizeFromObjects(cutoutObjects, sharedBinPlacement)
  }, [cutoutObjects, sharedBinPlacement])

  const combinedDimensionsNumeric = useMemo(() => {
    if (!sharedBinPlacement || !cutoutObjects.length) {
      return null
    }
    return (
      computeCombinedDimensionsNumeric(cutoutObjects, sharedBinPlacement) ??
      selectedObject?.dimensionsNumeric ??
      null
    )
  }, [cutoutObjects, sharedBinPlacement, selectedObject?.dimensionsNumeric])

  const objectsOutsideBin = useMemo(() => {
    if (!sharedBinPlacement) {
      return []
    }
    return listObjectsOutsideBin(
      cutoutObjects,
      sharedBinPlacement,
      gridfinitySettings.gridX,
      gridfinitySettings.gridY,
    )
  }, [
    cutoutObjects,
    sharedBinPlacement,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
  ])

  const objectsViewRevisionKey = useMemo(
    () => cutoutObjects.map((object) => `${object.id}:${object.viewRevision}`).join('|'),
    [cutoutObjects],
  )

  const finalizeFirstObjectPlacement = useCallback((object, nextSettings) => {
    const rotation = getObjectRotation(object)
    const spec = computePreviewBinSpec(
      object.dimensionsNumeric,
      object.gridfinityRecommendation,
      {
        gridX: nextSettings.gridX,
        gridY: nextSettings.gridY,
        previewClearanceMm: object.clearanceMm,
        previewWallHeightMm: nextSettings.previewWallHeightMm,
        previewObjectRecessMm: object.recessMm,
        geometry: object.geometry,
        orientationQuaternion: rotation,
      },
    )
    const binPreview = {
      baseHeightMm: spec.baseHeightMm,
      wallHeightMm: spec.wallHeightMm,
      objectRecessMm: object.recessMm,
      widthMm: spec.widthMm,
      depthMm: spec.depthMm,
    }
    const basePosition = resolveModelPlacement(object.geometry, rotation, binPreview)
    const clampedOffset = clampHorizontalPositionOffset(ZERO_OFFSET, {
      geometry: object.geometry,
      quaternion: rotation,
      basePosition,
      binPreview,
      previewClearanceMm: object.clearanceMm,
    })

    return {
      ...object,
      recessMm: nextSettings.previewObjectRecessMm,
      clearanceMm: nextSettings.previewClearanceMm,
      position: { x: clampedOffset.x, y: 0, z: clampedOffset.z },
    }
  }, [])

  const handleStlLoaded = useCallback(
    (loadResult) => {
      let object = createCutoutObjectFromLoad(loadResult)
      const nextSettings = gridfinitySettingsFromModel(cutoutObjectToModelView(object))
      object = finalizeFirstObjectPlacement(object, nextSettings)

      isInitializingUploadRef.current = true

      setCutoutObjects([object])
      setSelectedObjectId(object.id)
      setGridfinitySettings(nextSettings)
      setCameraFitRevision((key) => key + 1)

      perfMark('upload.model.visible')
    },
    [finalizeFirstObjectPlacement],
  )

  const handleAddModel = useCallback(
    (loadResult) => {
      const provisionalSettings = {
        ...gridfinitySettings,
        previewObjectRecessMm:
          selectedObject?.recessMm ?? gridfinitySettings.previewObjectRecessMm,
        previewClearanceMm:
          selectedObject?.clearanceMm ?? gridfinitySettings.previewClearanceMm,
      }

      let object = createCutoutObjectFromLoad(loadResult, {
        previewObjectRecessMm: provisionalSettings.previewObjectRecessMm,
        previewClearanceMm: provisionalSettings.previewClearanceMm,
      })

      const sharedPreview = computeSharedBinPlacement(
        cutoutObjects,
        provisionalSettings,
      )
      const initialPosition = computeInitialPositionForNewObject(
        cutoutObjects,
        object,
        sharedPreview,
      )
      object = { ...object, position: initialPosition }

      setCutoutObjects((current) => [...current, object])
      setSelectedObjectId(object.id)
      setCameraFitRevision((key) => key + 1)
    },
    [
      cutoutObjects,
      gridfinitySettings,
      selectedObject?.clearanceMm,
      selectedObject?.recessMm,
    ],
  )

  useEffect(() => {
    const owned = ownedObjectResourcesRef.current
    const currentIds = new Set(cutoutObjects.map((object) => object.id))

    for (const [id, resources] of owned) {
      if (!currentIds.has(id)) {
        disposeOwnedModelViewResources(resources)
        owned.delete(id)
      }
    }

    for (const object of cutoutObjects) {
      if (!owned.has(object.id)) {
        owned.set(object.id, {
          modelId: object.id,
          geometry: object.geometry,
          sourceObjectUrl: object.sourceObjectUrl,
        })
      }
    }
  }, [cutoutObjects])

  useEffect(() => {
    if (!cutoutObjects.length) {
      return
    }
    if (cutoutObjects.every((object) => object.viewRevision === 0)) {
      return
    }

    setGridfinitySettings((previous) =>
      mergeGridfinitySettingsFromCutoutObjects(
        previous,
        cutoutObjects,
        selectedObject,
      ),
    )
  }, [objectsViewRevisionKey, cutoutObjects, selectedObject])

  const {
    cutoutState,
    isCutoutStale,
    cutoutStatusMessage,
    cutoutError,
    booleanCutoutRenderGeometry,
    showBooleanCutoutResult,
    showUploadedModel,
    showBinShellGuide,
    devUndersideFlushDiagnostics,
    exportLoading,
    exportSummary,
    exportStlDisabled,
    exportStlLabel,
    handleExportStl,
    setRegenDebounceKind,
    completeUploadInitialization,
  } = useCutoutRegeneration({
    cutoutObjects,
    gridfinitySettings,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
    devToolsEnabled: GRIDFINITY_DEV_TOOLS_ENABLED,
    isInitializingUploadRef,
  })

  useLayoutEffect(() => {
    if (!isInitializingUploadRef.current || !cutoutObjects.length || !sharedBinPlacement) {
      return
    }
    completeUploadInitialization()
  }, [cutoutObjects.length, sharedBinPlacement, completeUploadInitialization])

  const cutoutStatusTone =
    cutoutState === CutoutLifecycleState.ERROR
      ? 'error'
      : cutoutState === CutoutLifecycleState.READY && !isCutoutStale
        ? 'success'
        : 'info'

  const clampHorizontalOffsetForObject = useCallback(
    (object, offset) => {
      if (!object || !sharedBinPlacement) {
        return ZERO_OFFSET
      }

      const rotation = getObjectRotation(object)
      const objectBinPlacement = computeObjectBinPlacement(
        sharedBinPlacement,
        object,
      )
      const basePosition = resolveModelPlacement(
        object.geometry,
        rotation,
        objectBinPlacement,
      )

      return clampHorizontalPositionOffset(offset, {
        geometry: object.geometry,
        quaternion: rotation,
        basePosition,
        binPreview: objectBinPlacement,
        previewClearanceMm: object.clearanceMm,
      })
    },
    [sharedBinPlacement],
  )

  useEffect(() => {
    if (!selectedObject || !sharedBinPlacement || isInitializingUploadRef.current) {
      return
    }

    setCutoutObjects((current) =>
      current.map((object) => {
        if (object.id !== selectedObject.id) {
          return object
        }
        const clamped = clampHorizontalOffsetForObject(object, object.position)
        if (
          clamped.x === object.position.x &&
          clamped.z === object.position.z
        ) {
          return object
        }
        return {
          ...object,
          position: { ...object.position, x: clamped.x, z: clamped.z },
        }
      }),
    )
  }, [
    selectedObject?.id,
    selectedObject?.viewRevision,
    sharedBinPlacement?.widthMm,
    sharedBinPlacement?.depthMm,
    sharedBinPlacement?.wallHeightMm,
    selectedObject?.clearanceMm,
    selectedObject?.recessMm,
    clampHorizontalOffsetForObject,
    selectedObject,
    sharedBinPlacement,
  ])

  const patchSelectedObject = useCallback((patch) => {
    setCutoutObjects((current) =>
      updateCutoutObject(current, selectedObjectId, patch),
    )
  }, [selectedObjectId])

  const handleSelectObject = useCallback(
    (objectId) => {
      const object = cutoutObjects.find((entry) => entry.id === objectId)
      if (!object) {
        return
      }

      setSelectedObjectId(objectId)
      setGridfinitySettings((previous) =>
        refreshPreviewPlacementFields(
          {
            ...previous,
            previewObjectRecessMm: object.recessMm,
            previewClearanceMm: object.clearanceMm,
          },
          cutoutObjectToModelView(object),
        ),
      )
    },
    [cutoutObjects],
  )

  const handleToggleObjectVisible = useCallback((objectId) => {
    setCutoutObjects((current) =>
      current.map((object) =>
        object.id === objectId ? { ...object, visible: object.visible === false } : object,
      ),
    )
  }, [])

  const handleToggleObjectEnabled = useCallback((objectId) => {
    setRegenDebounceKind('discrete')
    setCutoutObjects((current) =>
      current.map((object) =>
        object.id === objectId ? { ...object, enabled: object.enabled === false } : object,
      ),
    )
  }, [setRegenDebounceKind])

  const handleDeleteObject = useCallback(
    (objectId) => {
      setRegenDebounceKind('discrete')
      setCutoutObjects((current) => {
        const next = removeCutoutObject(current, objectId)
        if (next.length === 0) {
          setSelectedObjectId(null)
          setGridfinitySettings(DEFAULT_GRIDFINITY_SETTINGS)
          return next
        }

        if (selectedObjectId === objectId) {
          const nextSelected = next[0]
          setSelectedObjectId(nextSelected.id)
          setGridfinitySettings((previous) =>
            refreshPreviewPlacementFields(
              {
                ...previous,
                previewObjectRecessMm: nextSelected.recessMm,
                previewClearanceMm: nextSelected.clearanceMm,
              },
              cutoutObjectToModelView(nextSelected),
            ),
          )
        }
        return next
      })
    },
    [selectedObjectId, setRegenDebounceKind],
  )

  const handleHorizontalOffsetChange = useCallback(
    (offset) => {
      if (!selectedObjectId) {
        return
      }
      setRegenDebounceKind('transform')
      patchSelectedObject({
        position: {
          ...selectedObject?.position,
          x: offset.x ?? 0,
          z: offset.z ?? 0,
        },
      })
    },
    [patchSelectedObject, selectedObject?.position, selectedObjectId, setRegenDebounceKind],
  )

  const handleObjectRecessChange = useCallback(
    (recessMm) => {
      if (!selectedObject) {
        return
      }
      setRegenDebounceKind('transform')
      patchSelectedObject({ recessMm })
      setGridfinitySettings((current) =>
        refreshPreviewPlacementFields(
          { ...current, previewObjectRecessMm: recessMm },
          cutoutObjectToModelView(selectedObject),
        ),
      )
    },
    [patchSelectedObject, selectedObject, setRegenDebounceKind],
  )

  const handleRotate90 = useCallback(
    (axis) => {
      if (!selectedObject) {
        return
      }
      setRegenDebounceKind('discrete')
      setCutoutObjects((current) =>
        current.map((object) => {
          if (object.id !== selectedObject.id) {
            return object
          }
          const rotated = rotateCutoutObject90(object, axis)
          const clamped = clampHorizontalOffsetForObject(rotated, rotated.position)
          return {
            ...rotated,
            position: { ...rotated.position, x: clamped.x, z: clamped.z },
          }
        }),
      )
      setCameraFitRevision((key) => key + 1)
    },
    [clampHorizontalOffsetForObject, selectedObject, setRegenDebounceKind],
  )

  const handleCenterModel = useCallback(() => {
    if (!selectedObject) {
      return
    }
    patchSelectedObject({ position: ZERO_OFFSET })
  }, [patchSelectedObject, selectedObject])

  const handleResetPlacement = useCallback(() => {
    if (!selectedObject) {
      return
    }
    setCutoutObjects((current) =>
      current.map((object) =>
        object.id === selectedObject.id
          ? { ...resetCutoutObjectRotation(object), position: ZERO_OFFSET }
          : object,
      ),
    )
    setCameraFitRevision((key) => key + 1)
  }, [selectedObject])

  const handleResetPreviewWallHeight = useCallback(() => {
    setRegenDebounceKind('discrete')
    setGridfinitySettings((current) =>
      refreshPreviewPlacementFields(
        {
          ...current,
          previewWallHeightMm: roundMillimetersForDisplay(
            current.suggestedWallHeightMm,
          ),
        },
        cutoutObjectToModelView(selectedObject),
      ),
    )
  }, [selectedObject, setRegenDebounceKind])

  const handleResetPreviewObjectRecess = useCallback(() => {
    if (!selectedObject) {
      return
    }
    setRegenDebounceKind('discrete')
    const nextRecess = roundMillimetersForDisplay(
      gridfinitySettings.suggestedObjectRecessMm,
    )
    patchSelectedObject({ recessMm: nextRecess })
    setGridfinitySettings((current) =>
      refreshPreviewPlacementFields(
        {
          ...current,
          previewObjectRecessMm: nextRecess,
        },
        cutoutObjectToModelView(selectedObject),
      ),
    )
  }, [
    gridfinitySettings.suggestedObjectRecessMm,
    patchSelectedObject,
    selectedObject,
    setRegenDebounceKind,
  ])

  const handleResetPreviewClearance = useCallback(() => {
    if (!selectedObject) {
      return
    }
    setRegenDebounceKind('discrete')
    const nextClearance = roundMillimetersForDisplay(
      gridfinitySettings.suggestedPreviewClearanceMm,
    )
    patchSelectedObject({ clearanceMm: nextClearance })
    setGridfinitySettings((current) =>
      refreshPreviewPlacementFields(
        {
          ...current,
          previewClearanceMm: nextClearance,
        },
        cutoutObjectToModelView(selectedObject),
      ),
    )
  }, [
    gridfinitySettings.suggestedPreviewClearanceMm,
    patchSelectedObject,
    selectedObject,
    setRegenDebounceKind,
  ])

  const handleGridfinitySettingsChange = useCallback(
    (next, { debounceKind = 'default' } = {}) => {
      setRegenDebounceKind(debounceKind)

      setGridfinitySettings((current) => {
        const merged = { ...current, ...next }
        if (next.gridX !== undefined) {
          merged.gridX = clampGridCellCount(next.gridX, current.gridX)
        }
        if (next.gridY !== undefined) {
          merged.gridY = clampGridCellCount(next.gridY, current.gridY)
        }
        const withClearance = {
          ...merged,
          previewClearanceMm: clampPreviewClearanceMm(
            next.previewClearanceMm !== undefined
              ? next.previewClearanceMm
              : merged.previewClearanceMm,
          ),
        }
        return refreshPreviewPlacementFields(
          withClearance,
          cutoutObjectToModelView(selectedObject),
        )
      })

      if (!selectedObjectId) {
        return
      }

      const objectPatch = {}
      if (next.previewObjectRecessMm !== undefined) {
        objectPatch.recessMm = next.previewObjectRecessMm
      }
      if (next.previewClearanceMm !== undefined) {
        objectPatch.clearanceMm = clampPreviewClearanceMm(next.previewClearanceMm)
      }
      if (Object.keys(objectPatch).length > 0) {
        patchSelectedObject(objectPatch)
      }
    },
    [patchSelectedObject, selectedObject, selectedObjectId, setRegenDebounceKind],
  )

  const handleUseRecommendedGridSize = useCallback(() => {
    setRegenDebounceKind('discrete')
    setGridfinitySettings((current) => ({
      ...current,
      gridX: clampGridCellCount(current.suggestedGridX),
      gridY: clampGridCellCount(current.suggestedGridY),
    }))
  }, [setRegenDebounceKind])

  const cameraFitKey =
    (selectedObject?.id ?? 'none') +
    ':' +
    ((selectedObject?.viewRevision ?? 0) + cameraFitRevision)

  const sceneObjects = useMemo(
    () =>
      cutoutObjects.map((object) => ({
        object,
        binPlacement: computeObjectBinPlacement(sharedBinPlacement, object),
        positionOffset: {
          x: object.position?.x ?? 0,
          y: object.position?.y ?? 0,
          z: object.position?.z ?? 0,
        },
        isSelected: object.id === selectedObjectId,
        guideVisible: object.visible !== false,
      })),
    [cutoutObjects, selectedObjectId, sharedBinPlacement],
  )

  return (
    <div className="app-shell">
      <TopBar
        exportDisabled={exportStlDisabled}
        exportLoading={exportLoading}
        exportLabel={exportStlLabel}
        exportSummary={exportSummary}
        onExportStl={handleExportStl}
      />
      <div className="app-body">
        <LeftSidebar
          onStlLoaded={handleStlLoaded}
          hasModel={hasModel}
          onRotate90X={() => handleRotate90('x')}
          onRotate90Y={() => handleRotate90('y')}
          onRotate90Z={() => handleRotate90('z')}
          onCenterModel={handleCenterModel}
          onResetPlacement={handleResetPlacement}
          gridfinitySettings={gridfinitySettings}
          onGridfinitySettingsChange={handleGridfinitySettingsChange}
          onResetPreviewWallHeight={handleResetPreviewWallHeight}
          onResetPreviewObjectRecess={handleResetPreviewObjectRecess}
          onResetPreviewClearance={handleResetPreviewClearance}
          onUseRecommendedGridSize={handleUseRecommendedGridSize}
          cutoutObjects={cutoutObjects}
          selectedObjectId={selectedObjectId}
          onSelectObject={handleSelectObject}
          onToggleObjectVisible={handleToggleObjectVisible}
          onToggleObjectEnabled={handleToggleObjectEnabled}
          onDeleteObject={handleDeleteObject}
          onAddModel={handleAddModel}
          objectsOutsideBin={objectsOutsideBin}
          devUndersideStyle={devUndersideStyle}
          onDevUndersideStyleChange={setDevUndersideStyle}
          devExteriorFootprintProfile={devExteriorFootprintProfile}
          onDevExteriorFootprintProfileChange={setDevExteriorFootprintProfile}
          devUndersideHeightScale={devUndersideHeightScale}
          onDevUndersideHeightScaleChange={setDevUndersideHeightScale}
          devUndersideVerticalDistribution={devUndersideVerticalDistribution}
          onDevUndersideVerticalDistributionChange={
            setDevUndersideVerticalDistribution
          }
          devSlopeInsetPerSide={devSlopeInsetPerSide}
          onDevSlopeInsetPerSideChange={setDevSlopeInsetPerSide}
          devUndersideFlushDiagnostics={devUndersideFlushDiagnostics}
        />
        <Workspace
          hasModel={hasModel}
          sceneObjects={sceneObjects}
          sharedBinPlacement={sharedBinPlacement}
          selectedObject={selectedObject}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={handleHorizontalOffsetChange}
          onObjectRecessChange={handleObjectRecessChange}
          onSelectObject={handleSelectObject}
          onStlLoaded={handleStlLoaded}
          showUploadedModel={showUploadedModel}
          showBinShellGuide={showBinShellGuide}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
          cutoutStatusMessage={cutoutStatusMessage}
          cutoutStatusTone={cutoutStatusTone}
          cutoutError={cutoutError}
        />
        <RightSidebar
          hasModel={hasModel}
          dimensionsNumeric={combinedDimensionsNumeric}
          gridfinityRecommendation={combinedRecommendation}
        />
      </div>
    </div>
  )
}

export default App
