import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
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
  applyAutoGridSize,
  areGridfinitySuggestionFieldsEqual,
  gridfinitySettingsFromModel,
  isEffectiveAutoGridSizeEnabled,
  mergeGridfinitySettingsFromCutoutObjects,
  preserveManualGridDimensions,
  refreshPreviewPlacementFields,
} from './lib/gridfinity/gridfinitySettingsState.js'
import { clampGridCellCount } from './lib/gridfinity/gridCellCount.js'
import { disposeOwnedModelViewResources } from './lib/modelOrientation/disposeModelResources.js'
import { releaseCutoutAsset } from './lib/cutoutObjects/cutoutAssetRegistry.js'
import { removeSourceGeometryForAsset } from './lib/project/sourceGeometryCache.js'
import {
  copyCutoutObjectToClipboard,
  createCutoutObjectFromClipboard,
  hasCutoutModelClipboard,
  isCutoutModelCopyPasteEnabled,
  isTextEditingElement,
  onCutoutModelClipboardChange,
} from './lib/cutoutObjects/cutoutModelClipboard.js'
import { DEFAULT_EXTERIOR_FOOTPRINT_PROFILE } from './lib/gridfinity/blankBody/binExteriorFootprint.js'
import { DEFAULT_UNDERSIDE_HEIGHT_SCALE, DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION } from './lib/gridfinity/blankBody/undersideHeightScale.js'
import { DEFAULT_SLOPE_INSET_PER_SIDE_MM } from './lib/gridfinity/blankBody/undersideSlopeInset.js'
import { isGridfinityDevToolsEnabled } from './lib/gridfinity/gridfinityDevTools.js'
import { roundMillimetersForDisplay } from './lib/gridfinity/formatMillimeters.js'
import { useCutoutRegeneration } from './hooks/useCutoutRegeneration.js'
import { useProjectPersistence } from './hooks/useProjectPersistence.js'
import { useProjectHistory } from './hooks/useProjectHistory.js'
import { useResponsiveShell } from './hooks/useResponsiveShell.js'
import { useTemporaryStatus } from './hooks/useTemporaryStatus.js'
import { DEFAULT_PROJECT_NAME } from './lib/project/projectName.js'
import { planCenterModelCommit } from './lib/project/centerModelCommit.js'
import { logCenterModelCommit } from './lib/project/centerModelDiagnostics.js'
import {
  createCenterOperationId,
  logCenterTraceStart,
} from './lib/project/centerModelTrace.js'
import { createProjectHistorySnapshot } from './lib/project/projectHistory.js'
import {
  setSliderAdjusting,
  setTransformDragging,
} from './lib/workspace/editorInteraction.js'
import {
  applyPositionPatchToObjects,
  applyRecessPatchToObjects,
  applySinglePositionPatchToObjects,
  extractObjectTransformFields,
} from './lib/project/transformHistory.js'
import { logHistoryTransformLive, logHistoryTransformStart } from './lib/project/transformHistoryDiagnostics.js'
import {
  createRotationOperationId,
  logRotationBooleanInput,
  setPendingRotationOperation,
} from './lib/booleanCutout/rotationBooleanDiagnostics.js'
import { GeometryMode } from './lib/booleanCutout/geometryMode.js'
import { perfMark } from './lib/performance/uploadCutoutPerf.js'
import {
  beginUploadBooleanReadiness,
  createUploadBooleanReadiness,
  markUploadLayoutSettled,
  markUploadSettingsMerged,
} from './lib/booleanCutout/uploadBooleanReadiness.js'
import { finalizeUploadedCutoutObject } from './lib/cutoutObjects/finalizeUploadedCutoutObject.js'
import {
  logInitialUploadTimelineEvent,
  recordInitialUploadReadiness,
  recordInitialUploadLayoutEffectCleanup,
} from './lib/booleanCutout/initialUploadTimelineDiagnostics.js'
import { recordAppRender } from './lib/performance/editorRenderPerf.js'
import {
  computeObjectBinPlacement,
  computeSharedBinPlacement,
  recommendGridfinitySizeFromObjects,
  computeCombinedDimensionsNumeric,
} from './lib/cutoutObjects/combinedObjectBounds.js'
import { collectPlacementWarnings, buildPlacementValidationKey } from './lib/cutoutObjects/placementValidation.js'
import { computeInitialPositionForNewObject } from './lib/cutoutObjects/placementForNewObject.js'
import {
  ALIGN_FEATURE,
  alignObjectsToPrimary,
  applyExactGap,
  computeSelectionMeasurements,
  distributeEqualCenters,
  distributeEqualGaps,
} from './lib/cutoutObjects/arrangeObjects.js'
import { clearLiveAlignmentGuides } from './lib/cutoutObjects/alignmentSnap.js'
import { applyWorkspaceSelection } from './lib/cutoutObjects/workspaceSelection.js'
import {
  createCutoutObjectFromLoad,
  cutoutObjectToModelView,
  getEnabledCutoutObjects,
  getObjectRotation,
  getSelectedCutoutObject,
  removeCutoutObject,
  resetCutoutObjectRotation,
  rotateCutoutObject90,
  updateCutoutObject,
} from './lib/cutoutObjects/cutoutObjectState.js'
import {
  beginSelectionAttempt,
  clearSelectionAttempt,
  getPendingSelectionAttempt,
  logSelectionCommit,
  logSelectionMutation,
} from './lib/workspace/selectionDiagnostics.js'
import './App.css'

const ZERO_OFFSET = { x: 0, y: 0, z: 0 }
const GRIDFINITY_DEV_TOOLS_ENABLED = isGridfinityDevToolsEnabled()

function App() {
  recordAppRender()

  const [cutoutObjects, setCutoutObjects] = useState([])
  const [selectedObjectId, setSelectedObjectId] = useState(null)
  const [selectedObjectIds, setSelectedObjectIds] = useState([])
  const cutoutObjectsRef = useRef(cutoutObjects)
  const selectedObjectIdRef = useRef(selectedObjectId)
  const selectedObjectIdsRef = useRef(selectedObjectIds)
  cutoutObjectsRef.current = cutoutObjects
  selectedObjectIdRef.current = selectedObjectId
  selectedObjectIdsRef.current = selectedObjectIds
  const [snapAlignmentEnabled, setSnapAlignmentEnabled] = useState(true)
  const [moveSelectionTogether, setMoveSelectionTogether] = useState(false)
  const [gridfinitySettings, setGridfinitySettings] = useState(
    DEFAULT_GRIDFINITY_SETTINGS,
  )
  const [cameraFitRevision, setCameraFitRevision] = useState(0)
  const [accurateBackgroundModel, setAccurateBackgroundModel] = useState(true)
  const [autoCutoutUpdate, setAutoCutoutUpdate] = useState(true)
  const [ignoreInternalCavities, setIgnoreInternalCavities] = useState(false)
  const [showInstantCutouts, setShowInstantCutouts] = useState(true)
  const [instantPreviewStatusByObjectId, setInstantPreviewStatusByObjectId] = useState({})
  const [autoGridSizeEnabled, setAutoGridSizeEnabled] = useState(true)
  const gridfinitySettingsRef = useRef(gridfinitySettings)
  const autoGridSizeEnabledRef = useRef(autoGridSizeEnabled)
  gridfinitySettingsRef.current = gridfinitySettings
  autoGridSizeEnabledRef.current = autoGridSizeEnabled
  const [multipleObjectsPanelOpen, setMultipleObjectsPanelOpen] = useState(false)
  const [modelClipboardVersion, setModelClipboardVersion] = useState(0)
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
  const uploadBooleanReadinessRef = useRef(createUploadBooleanReadiness())
  const uploadEntryPointRef = useRef(null)
  const activeUploadOperationIdRef = useRef(null)
  const historyCutoutSyncRef = useRef({ revision: 0, direction: null })
  const centerModelRegenerationRef = useRef(null)
  const pendingCenterOperationRef = useRef(null)
  const projectNameRef = useRef(DEFAULT_PROJECT_NAME)
  const historyActionsRef = useRef({
    recordSnapshot: () => {},
    clearHistory: () => {},
    beginTransaction: () => {},
    commitTransaction: () => false,
    commitTransactionWithSnapshot: () => false,
    cancelTransaction: () => {},
    undo: () => false,
    redo: () => false,
    canUndo: false,
    canRedo: false,
  })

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

  const placementValidationKey = useMemo(
    () =>
      buildPlacementValidationKey(
        cutoutObjects,
        gridfinitySettings.gridX,
        gridfinitySettings.gridY,
      ),
    [cutoutObjects, gridfinitySettings.gridX, gridfinitySettings.gridY],
  )

  const placementWarnings = useMemo(() => {
    if (!sharedBinPlacement) {
      return []
    }
    return collectPlacementWarnings(
      cutoutObjects,
      sharedBinPlacement,
      gridfinitySettings.gridX,
      gridfinitySettings.gridY,
    )
  }, [
    placementValidationKey,
    sharedBinPlacement,
    cutoutObjects,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
  ])

  const objectsSuggestionKey = useMemo(
    () =>
      cutoutObjects
        .map(
          (object) =>
            `${object.id}:${object.viewRevision ?? 0}:${object.enabled !== false ? 1 : 0}:${object.position?.x ?? 0}:${object.position?.z ?? 0}:${object.clearanceMm ?? 0}:${object.recessMm ?? 0}`,
        )
        .sort()
        .join('|'),
    [cutoutObjects],
  )

  const finalizeFirstObjectPlacement = useCallback((object, nextSettings) => {
    const rotation = getObjectRotation(object)
    const resolvedRecessMm =
      nextSettings.previewObjectRecessMm ?? object.recessMm ?? 0
    const spec = computePreviewBinSpec(
      object.dimensionsNumeric,
      object.gridfinityRecommendation,
      {
        gridX: nextSettings.gridX,
        gridY: nextSettings.gridY,
        previewClearanceMm: nextSettings.previewClearanceMm,
        previewWallHeightMm: nextSettings.previewWallHeightMm,
        previewObjectRecessMm: resolvedRecessMm,
        geometry: object.geometry,
        orientationQuaternion: rotation,
      },
    )
    const binPreview = {
      baseHeightMm: spec.baseHeightMm,
      wallHeightMm: spec.wallHeightMm,
      objectRecessMm: resolvedRecessMm,
      widthMm: spec.widthMm,
      depthMm: spec.depthMm,
    }
    const basePosition = resolveModelPlacement(object.geometry, rotation, binPreview)
    const clampedOffset = clampHorizontalPositionOffset(ZERO_OFFSET, {
      geometry: object.geometry,
      quaternion: rotation,
      basePosition,
      binPreview,
      previewClearanceMm: nextSettings.previewClearanceMm,
    })

    return {
      ...object,
      recessMm: resolvedRecessMm,
      clearanceMm: nextSettings.previewClearanceMm ?? object.clearanceMm ?? 0,
      position: { x: clampedOffset.x, y: 0, z: clampedOffset.z },
    }
  }, [])

  const buildUploadReadinessExtras = useCallback(
    (overrides = {}) => ({
      cutoutObjectsPresent: cutoutObjects.length > 0,
      sourceGeometryReady: Boolean(cutoutObjects[0]?.geometry),
      sharedBinPlacementReady: Boolean(sharedBinPlacement),
      uploadInitCompleted: false,
      fingerprintExists: false,
      ...overrides,
    }),
    [cutoutObjects, sharedBinPlacement],
  )

  const handleStlLoaded = useCallback(
    (loadResult) => {
      const entryPoint =
        cutoutObjectsRef.current.length > 0
          ? 'replace-existing'
          : 'popup-new-model'

      const { object, gridfinitySettings: finalizedSettings, readiness } =
        finalizeUploadedCutoutObject({
          loadResult,
          finalizePlacement: finalizeFirstObjectPlacement,
          autoGridSizeEnabled: true,
          previousGridfinitySettings:
            entryPoint === 'replace-existing'
              ? gridfinitySettingsRef.current
              : null,
          enabledObjectCount: 1,
        })

      uploadEntryPointRef.current = entryPoint
      activeUploadOperationIdRef.current = loadResult.uploadOperationId ?? null

      beginUploadBooleanReadiness(uploadBooleanReadinessRef.current, {
        cutoutObjectsPresent: true,
        sourceGeometryReady: readiness.geometryReady,
        sharedBinPlacementReady: readiness.placementReady,
        uploadInitCompleted: false,
        fingerprintExists: false,
      })
      markUploadSettingsMerged(uploadBooleanReadinessRef.current, {
        cutoutObjectsPresent: true,
        sourceGeometryReady: readiness.geometryReady,
        sharedBinPlacementReady: readiness.placementReady,
        uploadInitCompleted: false,
        fingerprintExists: false,
      })
      recordInitialUploadReadiness('gridfinity-settings', { settingsReady: true })
      logInitialUploadTimelineEvent({
        event: 'settings-ready',
        objectId: object.id,
        assetId: object.assetId,
        settingsReady: true,
        geometryReady: readiness.geometryReady,
        orientationReady: readiness.orientationReady,
        placementReady: readiness.placementReady,
      })

      isInitializingUploadRef.current = true
      historyActionsRef.current.clearHistory()

      setCutoutObjects([object])
      setSelectedObjectId(object.id)
      setSelectedObjectIds([object.id])
      setAutoGridSizeEnabled(true)
      setGridfinitySettings(finalizedSettings)
      setCameraFitRevision((key) => key + 1)

      perfMark('upload.model.visible')
    },
    [finalizeFirstObjectPlacement],
  )

  const handleAddModel = useCallback(
    (loadResult) => {
      historyActionsRef.current.recordSnapshot()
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
      setSelectedObjectIds([object.id])
    },
    [
      cutoutObjects,
      gridfinitySettings,
      selectedObject?.clearanceMm,
      selectedObject?.recessMm,
    ],
  )

  useEffect(() => {
    return onCutoutModelClipboardChange(() => {
      setModelClipboardVersion((value) => value + 1)
    })
  }, [])

  const releaseOwnedObjectResources = useCallback(() => {
    const owned = ownedObjectResourcesRef.current
    for (const [, resources] of owned) {
      if (resources.assetId) {
        removeSourceGeometryForAsset(resources.assetId)
        releaseCutoutAsset(resources.assetId)
      } else {
        disposeOwnedModelViewResources(resources)
      }
    }
    owned.clear()
  }, [])

  useEffect(() => {
    const owned = ownedObjectResourcesRef.current
    const currentIds = new Set(cutoutObjects.map((object) => object.id))

    for (const [id, resources] of owned) {
      if (!currentIds.has(id)) {
        if (resources.assetId) {
          removeSourceGeometryForAsset(resources.assetId)
          releaseCutoutAsset(resources.assetId)
        } else {
          disposeOwnedModelViewResources(resources)
        }
        owned.delete(id)
      }
    }

    for (const object of cutoutObjects) {
      if (!owned.has(object.id)) {
        owned.set(object.id, {
          modelId: object.id,
          assetId: object.assetId ?? null,
          geometry: object.geometry,
          sourceObjectUrl: object.sourceObjectUrl,
        })
      }
    }
  }, [cutoutObjects])

  const handleInstantPreviewStatusChange = useCallback((objectId, status) => {
    setInstantPreviewStatusByObjectId((current) => {
      const previous = current[objectId]
      if (
        previous?.unavailable === status?.unavailable &&
        previous?.warning === status?.warning &&
        previous?.source === status?.source
      ) {
        return current
      }
      return { ...current, [objectId]: status }
    })
  }, [])

  useEffect(() => {
    const currentIds = new Set(cutoutObjects.map((object) => object.id))
    setInstantPreviewStatusByObjectId((current) => {
      let changed = false
      const next = {}
      for (const [objectId, status] of Object.entries(current)) {
        if (currentIds.has(objectId)) {
          next[objectId] = status
        } else {
          changed = true
        }
      }
      return changed ? next : current
    })
  }, [cutoutObjects])

  const enabledObjectCount = useMemo(
    () => getEnabledCutoutObjects(cutoutObjects).length,
    [cutoutObjects],
  )

  const centerModelDisabled = useMemo(() => {
    const enabledObjects = getEnabledCutoutObjects(cutoutObjects)
    if (enabledObjects.length === 0) {
      return true
    }
    if (enabledObjects.length === 1) {
      return false
    }
    return !enabledObjects.some((object) => object.id === selectedObjectId)
  }, [cutoutObjects, selectedObjectId])

  const effectiveAutoGridSizeEnabled = isEffectiveAutoGridSizeEnabled(
    autoGridSizeEnabled,
    enabledObjectCount,
  )

  const prevEnabledObjectCountRef = useRef(enabledObjectCount)

  useEffect(() => {
    if (!cutoutObjects.length) {
      return
    }

    const enabledCount = getEnabledCutoutObjects(cutoutObjects).length
    const previousEnabledCount = prevEnabledObjectCountRef.current
    const transitionedMultiToSingle =
      previousEnabledCount >= 2 && enabledCount === 1
    prevEnabledObjectCountRef.current = enabledCount

    const effectiveAuto = isEffectiveAutoGridSizeEnabled(
      autoGridSizeEnabled,
      enabledCount,
    )
    // Multi→single: keep current grid; resume auto only on the next geometry change.
    const shouldApplyAutoGrid = effectiveAuto && !transitionedMultiToSingle

    setGridfinitySettings((previous) => {
      const selected = getSelectedCutoutObject(cutoutObjects, selectedObjectId)
      const merged = mergeGridfinitySettingsFromCutoutObjects(
        previous,
        cutoutObjects,
        selected,
      )

      let next
      if (shouldApplyAutoGrid) {
        next = applyAutoGridSize(merged, true)
      } else {
        next = preserveManualGridDimensions(previous, merged)
      }

      if (
        areGridfinitySuggestionFieldsEqual(previous, next, {
          includeGridSize: shouldApplyAutoGrid,
        })
      ) {
        return previous
      }
      return next
    })

    if (isInitializingUploadRef.current) {
      markUploadSettingsMerged(
        uploadBooleanReadinessRef.current,
        buildUploadReadinessExtras(),
      )
    }
  }, [objectsSuggestionKey, selectedObjectId, autoGridSizeEnabled, buildUploadReadinessExtras])

  const {
    geometryMode,
    isCutoutStale,
    cutoutNeedsUpdate,
    cutoutRequired,
    cutoutStatusMessage,
    cutoutError,
    booleanCutoutRenderGeometry,
    showBooleanCutoutResult,
    exactResultFingerprint,
    currentCutoutFingerprint,
    showUploadedModel,
    showBinShellGuide,
    blankRenderGeometry,
    isUpdatingBlank,
    blankCacheKey,
    blankRequestId,
    blankError,
    blankRequestPending,
    devUndersideFlushDiagnostics,
    exportLoading,
    exportSummary,
    exportStlDisabled,
    exportStlLabel,
    exportFeedback,
    exportFeedbackTone,
    handleExportStl,
    setRegenDebounceKind,
    completeUploadInitialization,
    requestManualCutoutUpdate,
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
    uploadBooleanReadinessRef,
    accurateBackgroundModel,
    autoCutoutUpdate,
    ignoreInternalCavities,
    historyCutoutSyncRef,
    centerModelRegenerationRef,
    pendingCenterOperationRef,
    projectNameRef,
  })

  useEffect(() => {
    if (!isInitializingUploadRef.current) {
      return
    }
    if (!cutoutObjects.length) {
      return
    }
    if (!sharedBinPlacement) {
      return
    }
    if (!uploadBooleanReadinessRef.current.settingsMerged) {
      return
    }

    const session = uploadBooleanReadinessRef.current.session
    const entryPoint = uploadEntryPointRef.current
    const capturedOperationId = activeUploadOperationIdRef.current
    const frameId = requestAnimationFrame(() => {
      const completeLayoutAndUploadInit = () => {
        if (uploadBooleanReadinessRef.current.session !== session) {
          return
        }
        if (
          capturedOperationId != null &&
          activeUploadOperationIdRef.current !== capturedOperationId
        ) {
          return
        }

        if (cutoutObjectsRef.current.length === 1) {
          flushSync(() => {
            setCutoutObjects((current) => {
              if (current.length !== 1) {
                return current
              }
              const finalized = finalizeFirstObjectPlacement(
                current[0],
                gridfinitySettingsRef.current,
              )
              const previous = current[0]
              if (
                previous.recessMm === finalized.recessMm &&
                previous.clearanceMm === finalized.clearanceMm &&
                (previous.position?.x ?? 0) === (finalized.position?.x ?? 0) &&
                (previous.position?.z ?? 0) === (finalized.position?.z ?? 0)
              ) {
                return current
              }
              return [finalized]
            })
          })
        }

        markUploadLayoutSettled(
          uploadBooleanReadinessRef.current,
          buildUploadReadinessExtras(),
        )
        logInitialUploadTimelineEvent({
          event: 'placement-final',
          objectId: cutoutObjectsRef.current[0]?.id ?? null,
          assetId: cutoutObjectsRef.current[0]?.assetId ?? null,
          placementReady: true,
          settingsReady: true,
        })
        completeUploadInitialization()
      }

      if (entryPoint === 'popup-new-model') {
        requestAnimationFrame(completeLayoutAndUploadInit)
        return
      }

      completeLayoutAndUploadInit()
    })

    return () => {
      cancelAnimationFrame(frameId)
      recordInitialUploadLayoutEffectCleanup({
        capturedSession: session,
        capturedOperationId,
        terminal: false,
      })
    }
  }, [
    cutoutObjects.length,
    sharedBinPlacement,
    objectsSuggestionKey,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
    gridfinitySettings.previewWallHeightMm,
    gridfinitySettings.previewObjectRecessMm,
    completeUploadInitialization,
    buildUploadReadinessExtras,
    finalizeFirstObjectPlacement,
  ])

  const {
    statusMessage,
    statusTone,
    showSuccess,
    showError,
    clearStatus,
  } = useTemporaryStatus()

  const {
    projectDirty,
    projectSaving,
    projectLoading,
    projectLoadLabel,
    projectName,
    commitProjectName,
    handleSaveProject,
    handleOpenProjectClick,
    handleProjectFileInputChange,
    projectFileInputRef,
  } = useProjectPersistence({
    cutoutObjects,
    gridfinitySettings,
    autoGridSizeEnabled,
    selectedObjectId,
    selectedObjectIds,
    snapAlignmentEnabled,
    moveSelectionTogether,
    accurateBackgroundModel,
    autoCutoutUpdate,
    ignoreInternalCavities,
    isInitializingUploadRef,
    uploadBooleanReadinessRef,
    projectNameRef,
    setCutoutObjects,
    setGridfinitySettings,
    setSelectedObjectId,
    setSelectedObjectIds,
    setAutoGridSizeEnabled,
    setSnapAlignmentEnabled,
    setMoveSelectionTogether,
    setAccurateBackgroundModel,
    setAutoCutoutUpdate,
    setIgnoreInternalCavities,
    setCameraFitRevision,
    releaseOwnedObjectResources,
    onProjectRestored: () => historyActionsRef.current.clearHistory(),
    showSuccess,
    showError,
    clearStatus,
  })

  useEffect(() => {
    if (!exportFeedback) {
      return
    }
    if (exportFeedbackTone === 'success') {
      showSuccess('Export complete')
      return
    }
    if (exportFeedbackTone === 'error') {
      showError(exportFeedback)
    }
  }, [exportFeedback, exportFeedbackTone, showError, showSuccess])

  const projectHistory = useProjectHistory({
    cutoutObjects,
    gridfinitySettings,
    autoGridSizeEnabled,
    selectedObjectId,
    selectedObjectIds,
    setCutoutObjects,
    setGridfinitySettings,
    setAutoGridSizeEnabled,
    setSelectedObjectId,
    setSelectedObjectIds,
    historyCutoutSyncRef,
  })

  historyActionsRef.current = projectHistory

  const {
    leftSidebarOpen,
    toggleLeftSidebar,
    closeLeftSidebar,
    appShellLayoutClasses,
    isDrawerLayout,
  } = useResponsiveShell()

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (isTextEditingElement(event.target) || isTextEditingElement(document.activeElement)) {
        return
      }

      const key = event.key?.toLowerCase?.() ?? ''
      const modifier = event.ctrlKey || event.metaKey
      if (!modifier) {
        return
      }

      if (key === 'z' && !event.shiftKey) {
        if (!projectHistory.canUndo) {
          return
        }
        event.preventDefault()
        projectHistory.undo()
        return
      }

      if (key === 'y' || (key === 'z' && event.shiftKey)) {
        if (!projectHistory.canRedo) {
          return
        }
        event.preventDefault()
        projectHistory.redo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [projectHistory])

  const cutoutStatusTone =
    cutoutError?.primary
      ? 'error'
      : geometryMode === GeometryMode.ERROR
        ? 'error'
        : geometryMode === GeometryMode.EXACT_READY && !isCutoutStale
          ? 'success'
          : 'info'

  const exactCutterRefreshKey = useMemo(
    () => `${geometryMode}:${enabledObjectCount}`,
    [geometryMode, enabledObjectCount],
  )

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
    if (!selectedObjectId || !sharedBinPlacement || isInitializingUploadRef.current) {
      return
    }

    setCutoutObjects((current) => {
      const selected = current.find((object) => object.id === selectedObjectId)
      if (!selected) {
        return current
      }

      const clamped = clampHorizontalOffsetForObject(selected, selected.position)
      if (
        clamped.x === (selected.position?.x ?? 0) &&
        clamped.z === (selected.position?.z ?? 0)
      ) {
        return current
      }

      return current.map((object) =>
        object.id === selectedObjectId
          ? {
              ...object,
              position: { ...object.position, x: clamped.x, z: clamped.z },
            }
          : object,
      )
    })
  }, [
    selectedObjectId,
    selectedObject?.viewRevision,
    sharedBinPlacement?.widthMm,
    sharedBinPlacement?.depthMm,
    sharedBinPlacement?.wallHeightMm,
    selectedObject?.clearanceMm,
    selectedObject?.recessMm,
    clampHorizontalOffsetForObject,
  ])

  const patchSelectedObject = useCallback((patch) => {
    setCutoutObjects((current) =>
      updateCutoutObject(current, selectedObjectId, patch),
    )
  }, [selectedObjectId])

  const applyObjectPatches = useCallback((patches, { debounceKind = 'discrete' } = {}) => {
    if (!patches?.size) {
      return
    }
    setRegenDebounceKind(debounceKind)
    setCutoutObjects((current) =>
      current.map((object) => {
        const patch = patches.get(object.id)
        if (!patch) {
          return object
        }
        return {
          ...object,
          ...patch,
          position: patch.position
            ? { ...object.position, ...patch.position }
            : object.position,
        }
      }),
    )
  }, [setRegenDebounceKind])

  const syncPrimarySettings = useCallback((object) => {
    if (!object) {
      return
    }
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
  }, [])

  const handleSelectObject = useCallback(
    (objectId, { toggle = false, source = 'unknown' } = {}) => {
      const objects = cutoutObjectsRef.current
      const previousSelectedObjectId = selectedObjectIdRef.current
      const previousSelectedObjectIds = selectedObjectIdsRef.current

      if (!objectId) {
        logSelectionMutation({
          source,
          previousSelectedObjectId,
          nextSelectedObjectId: null,
          previousSelectedObjectIds,
          nextSelectedObjectIds: [],
        })
        setSelectedObjectId(null)
        setSelectedObjectIds([])
        clearLiveAlignmentGuides()
        clearSelectionAttempt()
        return
      }

      const nextSelection = applyWorkspaceSelection({
        objectId,
        toggle,
        cutoutObjects: objects,
        selectedObjectId: previousSelectedObjectId,
        selectedObjectIds: previousSelectedObjectIds,
      })

      if (!nextSelection) {
        if (import.meta.env?.DEV) {
          console.warn('[workspace-selection] ignored unknown object id', {
            source,
            objectId,
          })
        }
        clearSelectionAttempt()
        return
      }

      logSelectionMutation({
        source,
        objectId,
        toggle,
        previousSelectedObjectId,
        nextSelectedObjectId: nextSelection.selectedObjectId,
        previousSelectedObjectIds,
        nextSelectedObjectIds: nextSelection.selectedObjectIds,
      })

      setSelectedObjectId(nextSelection.selectedObjectId)
      setSelectedObjectIds(nextSelection.selectedObjectIds)
      if (nextSelection.primaryObject) {
        syncPrimarySettings(nextSelection.primaryObject)
      } else {
        clearLiveAlignmentGuides()
      }
    },
    [syncPrimarySettings],
  )

  useLayoutEffect(() => {
    const pending = getPendingSelectionAttempt()
    if (!pending) {
      return
    }
    logSelectionCommit({
      selectedObjectIdCommitted: selectedObjectId,
      selectedObjectIdsCommitted: selectedObjectIds,
    })
  }, [selectedObjectId, selectedObjectIds])

  const handleSelectAllObjects = useCallback(() => {
    if (!cutoutObjects.length) {
      return
    }
    const ids = cutoutObjects.map((object) => object.id)
    setSelectedObjectIds(ids)
    const primaryId = selectedObjectId && ids.includes(selectedObjectId)
      ? selectedObjectId
      : ids[ids.length - 1]
    setSelectedObjectId(primaryId)
    const primary = cutoutObjects.find((object) => object.id === primaryId)
    syncPrimarySettings(primary)
  }, [cutoutObjects, selectedObjectId, syncPrimarySettings])

  const handleClearSelection = useCallback(() => {
    handleSelectObject(null, { source: 'selection-clear' })
  }, [handleSelectObject])

  const resolveCutoutObject = useCallback((objectId) => {
    return cutoutObjectsRef.current.find((object) => object.id === objectId) ?? null
  }, [])

  const handleToggleObjectVisible = useCallback((objectId) => {
    setCutoutObjects((current) =>
      current.map((object) =>
        object.id === objectId ? { ...object, visible: object.visible === false } : object,
      ),
    )
  }, [])

  const handleToggleObjectEnabled = useCallback((objectId) => {
    historyActionsRef.current.recordSnapshot()
    setRegenDebounceKind('discrete')
    setCutoutObjects((current) =>
      current.map((object) =>
        object.id === objectId ? { ...object, enabled: object.enabled === false } : object,
      ),
    )
  }, [setRegenDebounceKind])

  const handleDeleteObject = useCallback(
    (objectId) => {
      historyActionsRef.current.recordSnapshot()
      setRegenDebounceKind('discrete')
      setCutoutObjects((current) => {
        const next = removeCutoutObject(current, objectId)
        if (next.length === 0) {
          setSelectedObjectId(null)
          setSelectedObjectIds([])
          setAutoGridSizeEnabled(true)
          setGridfinitySettings(DEFAULT_GRIDFINITY_SETTINGS)
          return next
        }

        setSelectedObjectIds((current) => {
          const filtered = current.filter((id) => id !== objectId && next.some((entry) => entry.id === id))
          return filtered.length > 0 ? filtered : [next[0].id]
        })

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

  const modelCopyPasteEnabled = isCutoutModelCopyPasteEnabled({
    multipleObjectsPanelOpen,
    objectCount: cutoutObjects.length,
  })
  const canCopySelectedModel = modelCopyPasteEnabled && Boolean(selectedObject)
  const canPasteModel =
    modelCopyPasteEnabled &&
    modelClipboardVersion >= 0 &&
    hasCutoutModelClipboard()

  const handleCopySelectedModel = useCallback(() => {
    if (!modelCopyPasteEnabled || !selectedObject) {
      return false
    }
    return copyCutoutObjectToClipboard(selectedObject)
  }, [modelCopyPasteEnabled, selectedObject])

  const handlePasteModel = useCallback(() => {
    if (!modelCopyPasteEnabled) {
      return false
    }

    historyActionsRef.current.recordSnapshot()
    let pasted = null
    setCutoutObjects((current) => {
      pasted = createCutoutObjectFromClipboard(current)
      if (!pasted) {
        return current
      }
      return [...current, pasted]
    })

    if (!pasted) {
      return false
    }

    setSelectedObjectId(pasted.id)
    setSelectedObjectIds([pasted.id])
    setRegenDebounceKind('discrete')
    setGridfinitySettings((previous) =>
      refreshPreviewPlacementFields(
        {
          ...previous,
          previewObjectRecessMm: pasted.recessMm,
          previewClearanceMm: pasted.clearanceMm,
        },
        cutoutObjectToModelView(pasted),
      ),
    )
    return true
  }, [modelCopyPasteEnabled, setRegenDebounceKind])

  useEffect(() => {
    if (!modelCopyPasteEnabled) {
      return undefined
    }

    const handleKeyDown = (event) => {
      const key = event.key?.toLowerCase?.() ?? ''
      const isModifier = event.ctrlKey || event.metaKey
      if (!isModifier || (key !== 'c' && key !== 'v')) {
        return
      }

      if (isTextEditingElement(event.target) || isTextEditingElement(document.activeElement)) {
        return
      }

      if (key === 'c') {
        if (!selectedObject) {
          return
        }
        event.preventDefault()
        handleCopySelectedModel()
        return
      }

      if (key === 'v') {
        if (!hasCutoutModelClipboard()) {
          return
        }
        event.preventDefault()
        handlePasteModel()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    handleCopySelectedModel,
    handlePasteModel,
    modelCopyPasteEnabled,
    selectedObject,
  ])

  const arrangeMeasurements = useMemo(() => {
    if (selectedObjectIds.length < 2 || !sharedBinPlacement) {
      return null
    }
    return computeSelectionMeasurements({
      objects: cutoutObjects,
      selectedIds: selectedObjectIds,
      binPreview: sharedBinPlacement,
    })
  }, [cutoutObjects, selectedObjectIds, sharedBinPlacement])

  const handleAlignObjects = useCallback(
    (axis, feature = ALIGN_FEATURE.CENTER) => {
      if (!selectedObjectId || selectedObjectIds.length < 2 || !sharedBinPlacement) {
        return
      }
      historyActionsRef.current.recordSnapshot()
      const patches = alignObjectsToPrimary({
        objects: cutoutObjects,
        selectedIds: selectedObjectIds,
        primaryId: selectedObjectId,
        axis,
        feature,
        binPreview: sharedBinPlacement,
      })
      applyObjectPatches(patches)
    },
    [
      applyObjectPatches,
      cutoutObjects,
      selectedObjectId,
      selectedObjectIds,
      sharedBinPlacement,
    ],
  )

  const handleDistributeEqualCenters = useCallback(
    (axis) => {
      if (selectedObjectIds.length < 3 || !sharedBinPlacement) {
        return
      }
      historyActionsRef.current.recordSnapshot()
      applyObjectPatches(
        distributeEqualCenters({
          objects: cutoutObjects,
          selectedIds: selectedObjectIds,
          axis,
          binPreview: sharedBinPlacement,
        }),
      )
    },
    [applyObjectPatches, cutoutObjects, selectedObjectIds, sharedBinPlacement],
  )

  const handleDistributeEqualGaps = useCallback(
    (axis) => {
      if (selectedObjectIds.length < 3 || !sharedBinPlacement) {
        return
      }
      historyActionsRef.current.recordSnapshot()
      applyObjectPatches(
        distributeEqualGaps({
          objects: cutoutObjects,
          selectedIds: selectedObjectIds,
          axis,
          binPreview: sharedBinPlacement,
        }),
      )
    },
    [applyObjectPatches, cutoutObjects, selectedObjectIds, sharedBinPlacement],
  )

  const handleApplyExactGap = useCallback(
    (axis, gapMm) => {
      if (selectedObjectIds.length < 2 || !sharedBinPlacement) {
        return
      }
      historyActionsRef.current.recordSnapshot()
      applyObjectPatches(
        applyExactGap({
          objects: cutoutObjects,
          selectedIds: selectedObjectIds,
          axis,
          gapMm,
          binPreview: sharedBinPlacement,
        }),
      )
    },
    [applyObjectPatches, cutoutObjects, selectedObjectIds, sharedBinPlacement],
  )

  const handlePatchObjectPositions = useCallback(
    (positionById) => {
      if (!positionById || Object.keys(positionById).length === 0) {
        return
      }
      setRegenDebounceKind('transform')
      setCutoutObjects((current) =>
        current.map((object) => {
          const nextPosition = positionById[object.id]
          if (!nextPosition) {
            return object
          }
          return {
            ...object,
            position: {
              ...object.position,
              x: nextPosition.x ?? object.position?.x ?? 0,
              z: nextPosition.z ?? object.position?.z ?? 0,
            },
          }
        }),
      )
    },
    [setRegenDebounceKind],
  )

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') {
        return
      }
      if (isTextEditingElement(event.target) || isTextEditingElement(document.activeElement)) {
        return
      }
      if (selectedObjectIds.length > 1) {
        event.preventDefault()
        handleClearSelection()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleClearSelection, selectedObjectIds.length])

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

      const operationId = createRotationOperationId()
      const objectBinPlacement = sharedBinPlacement
        ? computeObjectBinPlacement(sharedBinPlacement, selectedObject)
        : null

      logRotationBooleanInput({
        phase: 'before',
        operationId,
        object: selectedObject,
        binPreview: objectBinPlacement,
        buttonAxis: axis,
      })

      const rotatedPreview = rotateCutoutObject90(selectedObject, axis)
      const clampedPreview = clampHorizontalOffsetForObject(
        rotatedPreview,
        rotatedPreview.position,
      )
      const rotatedAfter = {
        ...rotatedPreview,
        position: { ...rotatedPreview.position, x: clampedPreview.x, z: clampedPreview.z },
      }

      logRotationBooleanInput({
        phase: 'after',
        operationId,
        object: rotatedAfter,
        binPreview: objectBinPlacement
          ? computeObjectBinPlacement(sharedBinPlacement, rotatedAfter)
          : null,
        buttonAxis: axis,
      })

      setPendingRotationOperation({
        operationId,
        objectId: selectedObject.id,
        buttonAxis: axis,
        fingerprintBefore: null,
      })

      historyActionsRef.current.recordSnapshot()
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
    },
    [clampHorizontalOffsetForObject, selectedObject, setRegenDebounceKind, sharedBinPlacement],
  )

  const handleCenterModel = useCallback(() => {
    setTransformDragging(false)
    setSliderAdjusting(false)

    const plan = planCenterModelCommit({
      cutoutObjects: cutoutObjectsRef.current,
      selectedObjectId: selectedObjectIdRef.current,
      gridfinitySettings: gridfinitySettingsRef.current,
      devToolsEnabled: GRIDFINITY_DEV_TOOLS_ENABLED,
      devUndersideStyle,
      devExteriorFootprintProfile,
      devUndersideHeightScale,
      devUndersideVerticalDistribution,
      devSlopeInsetPerSide,
    })

    if (!plan) {
      return
    }

    logCenterModelCommit({
      objectId: plan.objectId,
      previousTransform: plan.previousTransform,
      centeredTransform: plan.centeredTransform,
      fingerprintBefore: plan.fingerprintBefore,
      fingerprintAfter: plan.fingerprintAfter,
      fingerprintsDiffer: plan.fingerprintsDiffer,
    })

    const centerOperationId = createCenterOperationId()
    logCenterTraceStart({
      centerOperationId,
      objectId: plan.objectId,
      enabledObjectCount: getEnabledCutoutObjects(cutoutObjectsRef.current).length,
      transformBefore: plan.previousTransform,
      fingerprintBefore: plan.fingerprintBefore,
    })

    historyActionsRef.current.beginTransaction()
    setRegenDebounceKind('discrete')
    setCutoutObjects(plan.nextObjects)

    const snapshot = createProjectHistorySnapshot({
      cutoutObjects: plan.nextObjects,
      gridfinitySettings: gridfinitySettingsRef.current,
      autoGridSizeEnabled: autoGridSizeEnabledRef.current,
    })
    historyActionsRef.current.commitTransactionWithSnapshot(snapshot, {
      objectId: plan.objectId,
    })

    pendingCenterOperationRef.current = {
      centerOperationId,
      objectId: plan.objectId,
      fingerprintBefore: plan.fingerprintBefore,
      fingerprintAfter: plan.fingerprintAfter,
      fingerprintsDiffer: plan.fingerprintsDiffer,
      transformBefore: plan.previousTransform,
      transformAfter: plan.centeredTransform,
      stateCommitted: false,
    }
    centerModelRegenerationRef.current = null
  }, [
    devExteriorFootprintProfile,
    devSlopeInsetPerSide,
    devUndersideHeightScale,
    devUndersideStyle,
    devUndersideVerticalDistribution,
    setRegenDebounceKind,
  ])

  const handleResetPlacement = useCallback(() => {
    if (!selectedObject) {
      return
    }
    historyActionsRef.current.recordSnapshot()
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
    historyActionsRef.current.recordSnapshot()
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
    historyActionsRef.current.recordSnapshot()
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
    historyActionsRef.current.recordSnapshot()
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
      if (debounceKind !== 'slider') {
        historyActionsRef.current.recordSnapshot()
      }
      setRegenDebounceKind(debounceKind)

      if (next.gridX !== undefined || next.gridY !== undefined) {
        setAutoGridSizeEnabled(false)
      }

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
    historyActionsRef.current.recordSnapshot()
    setRegenDebounceKind('discrete')
    setGridfinitySettings((current) => ({
      ...current,
      gridX: clampGridCellCount(current.suggestedGridX),
      gridY: clampGridCellCount(current.suggestedGridY),
    }))
  }, [setRegenDebounceKind])

  const handleSettingsTransactionStart = useCallback(() => {
    historyActionsRef.current.beginTransaction()
  }, [])

  const handleSettingsTransactionCommit = useCallback(() => {
    historyActionsRef.current.commitTransaction()
  }, [])

  const handleTransformTransactionStart = useCallback(({ objectId } = {}) => {
    const object =
      cutoutObjectsRef.current.find((entry) => entry.id === objectId) ?? null
    if (object) {
      logHistoryTransformStart({
        objectId,
        startTransform: extractObjectTransformFields(object),
      })
    }
    historyActionsRef.current.beginTransaction()
  }, [])

  const handleTransformDragCommit = useCallback((patch) => {
    if (!patch) {
      historyActionsRef.current.cancelTransaction()
      return
    }

    setRegenDebounceKind('transform')

    let nextObjects = cutoutObjectsRef.current
    let nextGridfinitySettings = gridfinitySettingsRef.current

    if (patch.type === 'positions') {
      nextObjects = applyPositionPatchToObjects(nextObjects, patch.positionById)
    } else if (patch.type === 'position') {
      nextObjects = applySinglePositionPatchToObjects(
        nextObjects,
        patch.objectId,
        patch.offset,
      )
    } else if (patch.type === 'recess') {
      nextObjects = applyRecessPatchToObjects(
        nextObjects,
        patch.objectId,
        patch.recessMm,
      )
      const updatedObject =
        nextObjects.find((object) => object.id === patch.objectId) ?? null
      if (updatedObject) {
        nextGridfinitySettings = refreshPreviewPlacementFields(
          {
            ...nextGridfinitySettings,
            previewObjectRecessMm: patch.recessMm,
          },
          cutoutObjectToModelView(updatedObject),
        )
      }
    }

    const changedObject =
      nextObjects.find((object) => object.id === patch.objectId) ?? null
    if (changedObject) {
      logHistoryTransformLive({
        objectId: changedObject.id,
        finalTransform: extractObjectTransformFields(changedObject),
      })
    }

    setCutoutObjects(nextObjects)
    if (nextGridfinitySettings !== gridfinitySettingsRef.current) {
      setGridfinitySettings(nextGridfinitySettings)
    }

    const snapshot = createProjectHistorySnapshot({
      cutoutObjects: nextObjects,
      gridfinitySettings: nextGridfinitySettings,
      autoGridSizeEnabled: autoGridSizeEnabledRef.current,
    })

    const committed = historyActionsRef.current.commitTransactionWithSnapshot(
      snapshot,
      { objectId: patch.objectId ?? null },
    )
    if (!committed) {
      historyActionsRef.current.cancelTransaction()
    }
  }, [setRegenDebounceKind])

  const cameraFitKey = cameraFitRevision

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
        isMultiSelected: selectedObjectIds.includes(object.id),
        guideVisible: object.visible !== false,
        cutoutEnabled: object.enabled !== false,
      })),
    [cutoutObjects, selectedObjectId, selectedObjectIds, sharedBinPlacement],
  )

  return (
    <div className={['app-shell', ...appShellLayoutClasses].join(' ')}>
      <TopBar
        exportDisabled={exportStlDisabled}
        exportLoading={exportLoading}
        exportLabel={exportStlLabel}
        exportSummary={exportSummary}
        onExportStl={handleExportStl}
        canUndo={projectHistory.canUndo}
        canRedo={projectHistory.canRedo}
        onUndo={projectHistory.undo}
        onRedo={projectHistory.redo}
        projectSaving={projectSaving}
        projectLoading={projectLoading}
        projectLoadLabel={projectLoadLabel}
        projectName={projectName}
        onCommitProjectName={commitProjectName}
        onSaveProject={handleSaveProject}
        onOpenProject={handleOpenProjectClick}
        projectFileInputRef={projectFileInputRef}
        onProjectFileInputChange={handleProjectFileInputChange}
      />
      <div className="app-body">
        {isDrawerLayout && leftSidebarOpen ? (
          <button
            type="button"
            className="sidebar-backdrop"
            onClick={closeLeftSidebar}
            aria-label="Close tools panel"
          />
        ) : null}
        <LeftSidebar
          showCloseButton={isDrawerLayout}
          onCloseSidebar={closeLeftSidebar}
          onStlLoaded={handleStlLoaded}
          hasModel={hasModel}
          onRotate90X={() => handleRotate90('x')}
          onRotate90Y={() => handleRotate90('y')}
          onRotate90Z={() => handleRotate90('z')}
          onCenterModel={handleCenterModel}
          centerModelDisabled={centerModelDisabled}
          onResetPlacement={handleResetPlacement}
          gridfinitySettings={gridfinitySettings}
          onGridfinitySettingsChange={handleGridfinitySettingsChange}
          onSettingsTransactionStart={handleSettingsTransactionStart}
          onSettingsTransactionCommit={handleSettingsTransactionCommit}
          onResetPreviewWallHeight={handleResetPreviewWallHeight}
          onResetPreviewObjectRecess={handleResetPreviewObjectRecess}
          onResetPreviewClearance={handleResetPreviewClearance}
          onUseRecommendedGridSize={handleUseRecommendedGridSize}
          cutoutObjects={cutoutObjects}
          selectedObjectId={selectedObjectId}
          selectedObjectIds={selectedObjectIds}
          onSelectObject={handleSelectObject}
          onSelectAllObjects={handleSelectAllObjects}
          onClearSelection={handleClearSelection}
          onToggleObjectVisible={handleToggleObjectVisible}
          onToggleObjectEnabled={handleToggleObjectEnabled}
          onDeleteObject={handleDeleteObject}
          onAddModel={handleAddModel}
          onCopySelectedModel={handleCopySelectedModel}
          onPasteModel={handlePasteModel}
          canCopySelectedModel={canCopySelectedModel}
          canPasteModel={canPasteModel}
          modelCopyPasteEnabled={modelCopyPasteEnabled}
          onMultipleObjectsPanelOpenChange={setMultipleObjectsPanelOpen}
          arrangeMeasurements={arrangeMeasurements}
          snapAlignmentEnabled={snapAlignmentEnabled}
          onSnapAlignmentEnabledChange={setSnapAlignmentEnabled}
          moveSelectionTogether={moveSelectionTogether}
          onMoveSelectionTogetherChange={setMoveSelectionTogether}
          onAlignObjects={handleAlignObjects}
          onDistributeEqualCenters={handleDistributeEqualCenters}
          onDistributeEqualGaps={handleDistributeEqualGaps}
          onApplyExactGap={handleApplyExactGap}
          placementWarnings={placementWarnings}
          highlightManualGridControls={!effectiveAutoGridSizeEnabled && enabledObjectCount >= 2}
          accurateBackgroundModel={accurateBackgroundModel}
          onAccurateBackgroundModelChange={setAccurateBackgroundModel}
          showInstantCutouts={showInstantCutouts}
          onShowInstantCutoutsChange={setShowInstantCutouts}
          instantPreviewStatusByObjectId={instantPreviewStatusByObjectId}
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
          leftSidebarOpen={leftSidebarOpen}
          onToggleLeftSidebar={toggleLeftSidebar}
          hasModel={hasModel}
          sceneObjects={sceneObjects}
          sharedBinPlacement={sharedBinPlacement}
          selectedObject={selectedObject}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={handleHorizontalOffsetChange}
          onObjectRecessChange={handleObjectRecessChange}
          onSelectObject={handleSelectObject}
          onPatchObjectPositions={handlePatchObjectPositions}
          onTransformTransactionStart={handleTransformTransactionStart}
          onTransformDragCommit={handleTransformDragCommit}
          selectedObjectIds={selectedObjectIds}
          resolveCutoutObject={resolveCutoutObject}
          snapAlignmentEnabled={snapAlignmentEnabled}
          moveSelectionTogether={moveSelectionTogether}
          onStlLoaded={handleStlLoaded}
          showUploadedModel={showUploadedModel}
          showBinShellGuide={showBinShellGuide}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
          exactResultFingerprint={exactResultFingerprint}
          currentCutoutFingerprint={currentCutoutFingerprint}
          blankRenderGeometry={blankRenderGeometry}
          isUpdatingBlank={isUpdatingBlank}
          blankCacheKey={blankCacheKey}
          blankRequestId={blankRequestId}
          blankError={blankError}
          blankRequestPending={blankRequestPending}
          showInstantCutouts={showInstantCutouts}
          onInstantPreviewStatusChange={handleInstantPreviewStatusChange}
          instantPreviewStatusByObjectId={instantPreviewStatusByObjectId}
          exactCutterRefreshKey={exactCutterRefreshKey}
          isCutoutStale={isCutoutStale}
          cutoutRequired={cutoutRequired}
          geometryMode={geometryMode}
          cutoutStatusMessage={cutoutStatusMessage}
          cutoutStatusTone={cutoutStatusTone}
          cutoutError={cutoutError}
        />
        <RightSidebar
          hasModel={hasModel}
          dimensionsNumeric={combinedDimensionsNumeric}
          gridfinityRecommendation={combinedRecommendation}
          statusMessage={cutoutError?.primary ? cutoutStatusMessage : statusMessage}
          statusTone={cutoutError?.primary ? cutoutStatusTone : statusTone}
          projectDirty={projectDirty}
          multiModelEditing={enabledObjectCount >= 2}
          autoCutoutUpdate={autoCutoutUpdate}
          onAutoCutoutUpdateChange={setAutoCutoutUpdate}
          ignoreInternalCavities={ignoreInternalCavities}
          onIgnoreInternalCavitiesChange={setIgnoreInternalCavities}
          cutoutNeedsUpdate={cutoutNeedsUpdate}
          cutoutRequired={cutoutRequired}
          cutoutGenerating={geometryMode === GeometryMode.GENERATING_EXACT}
          onUpdateCutout={requestManualCutoutUpdate}
        />
      </div>
    </div>
  )
}

export default App
