import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import TopBar from './components/TopBar/TopBar.jsx'
import LeftSidebar from './components/LeftSidebar/LeftSidebar.jsx'
import RightSidebar from './components/RightSidebar/RightSidebar.jsx'
import Workspace from './components/Workspace/Workspace.jsx'
import {
  createModelId,
  createModelViewState,
  getCombinedRotation,
  resetModelRotation,
  rotateUserModel90,
} from './lib/modelOrientation/modelView.js'
import { resolveModelPlacement } from './lib/modelOrientation/resolveModelPlacement.js'
import { computePreviewBinSpec } from './lib/gridfinity/previewBinDimensions.js'
import { clampPreviewClearanceMm } from './lib/gridfinity/previewClearance.js'
import {
  clampHorizontalPositionOffset,
} from './lib/gridfinity/previewPlacementBounds.js'
import {
  DEFAULT_GRIDFINITY_SETTINGS,
  gridfinitySettingsFromModel,
  mergeGridfinitySettingsFromModelView,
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
import './App.css'

const ZERO_OFFSET = { x: 0, y: 0, z: 0 }
const GRIDFINITY_DEV_TOOLS_ENABLED = isGridfinityDevToolsEnabled()

function App() {
  const [modelView, setModelView] = useState(null)
  const [gridfinitySettings, setGridfinitySettings] = useState(
    DEFAULT_GRIDFINITY_SETTINGS,
  )
  const [positionOffset, setPositionOffset] = useState(ZERO_OFFSET)
  const [cameraFitRevision, setCameraFitRevision] = useState(0)
  const [modelTransformSelected, setModelTransformSelected] = useState(false)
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
  const loadedModelIdRef = useRef(null)
  const ownedModelResourcesRef = useRef(null)
  const isInitializingUploadRef = useRef(false)

  const handleStlLoaded = useCallback((loadResult) => {
    const modelId = createModelId()
    const nextModelView = createModelViewState(loadResult.geometry, {
      modelId,
      sourceObjectUrl: loadResult.objectUrl,
      sourceFileName: loadResult.fileName,
    })
    const nextSettings = gridfinitySettingsFromModel(nextModelView)
    const rotation = getCombinedRotation(
      nextModelView.autoOrientation,
      nextModelView.userRotation,
    )
    const spec = computePreviewBinSpec(
      nextModelView.dimensionsNumeric,
      nextModelView.gridfinityRecommendation,
      {
        gridX: nextSettings.gridX,
        gridY: nextSettings.gridY,
        previewClearanceMm: nextSettings.previewClearanceMm,
        previewWallHeightMm: nextSettings.previewWallHeightMm,
        previewObjectRecessMm: nextSettings.previewObjectRecessMm,
        geometry: nextModelView.geometry,
        orientationQuaternion: rotation,
      },
    )
    const binPreview = {
      baseHeightMm: spec.baseHeightMm,
      wallHeightMm: spec.wallHeightMm,
      objectRecessMm: spec.objectRecessMm,
      widthMm: spec.widthMm,
      depthMm: spec.depthMm,
    }
    const basePosition = resolveModelPlacement(
      nextModelView.geometry,
      rotation,
      binPreview,
    )
    const clampedOffset = clampHorizontalPositionOffset(ZERO_OFFSET, {
      geometry: nextModelView.geometry,
      quaternion: rotation,
      basePosition,
      binPreview,
      previewClearanceMm: nextSettings.previewClearanceMm,
    })

    isInitializingUploadRef.current = true
    loadedModelIdRef.current = modelId

    setModelView(nextModelView)
    setGridfinitySettings(nextSettings)
    setPositionOffset(clampedOffset)
    setCameraFitRevision((key) => key + 1)

    perfMark('upload.model.visible')
  }, [])

  const handleSelectModelTransform = useCallback(() => {
    setModelTransformSelected(true)
  }, [])

  const handleDeselectModelTransform = useCallback(() => {
    setModelTransformSelected(false)
  }, [])

  useEffect(() => {
    setModelTransformSelected(false)
  }, [modelView?.modelId])

  useEffect(() => {
    const previous = ownedModelResourcesRef.current
    const next = modelView
      ? {
          modelId: modelView.modelId,
          geometry: modelView.geometry,
          sourceObjectUrl: modelView.sourceObjectUrl,
        }
      : null

    if (previous && (!next || previous.modelId !== next.modelId)) {
      disposeOwnedModelViewResources(previous)
    }

    ownedModelResourcesRef.current = next
  }, [modelView?.modelId, modelView?.geometry, modelView?.sourceObjectUrl])

  useEffect(() => {
    if (!modelView) {
      loadedModelIdRef.current = null
      return
    }

    if (modelView.viewRevision === 0) {
      return
    }

    setGridfinitySettings((previous) =>
      mergeGridfinitySettingsFromModelView(previous, modelView),
    )
  }, [modelView?.modelId, modelView?.viewRevision])

  const binPlacement = useMemo(() => {
    if (!modelView?.dimensionsNumeric || !modelView?.gridfinityRecommendation) {
      return null
    }

    const spec = computePreviewBinSpec(
      modelView.dimensionsNumeric,
      modelView.gridfinityRecommendation,
      {
        gridX: gridfinitySettings.gridX,
        gridY: gridfinitySettings.gridY,
        previewClearanceMm: gridfinitySettings.previewClearanceMm,
        previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
        previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
        geometry: modelView.geometry,
        orientationQuaternion: getCombinedRotation(
          modelView.autoOrientation,
          modelView.userRotation,
        ),
      },
    )

    return {
      objectHeightMm: modelView.dimensionsNumeric.y,
      previewClearanceMm: gridfinitySettings.previewClearanceMm,
      ...spec,
    }
  }, [
    modelView?.dimensionsNumeric,
    modelView?.gridfinityRecommendation,
    modelView?.viewRevision,
    modelView?.autoOrientation,
    modelView?.userRotation,
    modelView?.geometry,
    gridfinitySettings.previewClearanceMm,
    gridfinitySettings.previewWallHeightMm,
    gridfinitySettings.previewObjectRecessMm,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
  ])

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
    exportPreparing,
    exportFeedback,
    exportFeedbackTone,
    exportStlDisabled,
    exportStlLabel,
    handleExportStl,
    setRegenDebounceKind,
    completeUploadInitialization,
  } = useCutoutRegeneration({
    modelView,
    gridfinitySettings,
    positionOffset,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
    devToolsEnabled: GRIDFINITY_DEV_TOOLS_ENABLED,
    isInitializingUploadRef,
  })

  useLayoutEffect(() => {
    if (!isInitializingUploadRef.current || !modelView || !binPlacement) {
      return
    }
    completeUploadInitialization()
  }, [modelView?.modelId, binPlacement, completeUploadInitialization])

  const cutoutStatusTone =
    cutoutState === CutoutLifecycleState.ERROR
      ? 'error'
      : cutoutState === CutoutLifecycleState.READY && !isCutoutStale
        ? 'success'
        : 'info'

  const clampHorizontalOffset = useCallback(
    (offset) => {
      if (!modelView) {
        return ZERO_OFFSET
      }

      const rotation = getCombinedRotation(
        modelView.autoOrientation,
        modelView.userRotation,
      )
      const basePosition = resolveModelPlacement(
        modelView.geometry,
        rotation,
        binPlacement,
      )

      return clampHorizontalPositionOffset(offset, {
        geometry: modelView.geometry,
        quaternion: rotation,
        basePosition,
        binPreview: binPlacement,
        previewClearanceMm: gridfinitySettings.previewClearanceMm,
      })
    },
    [modelView, binPlacement, gridfinitySettings.previewClearanceMm],
  )

  useEffect(() => {
    if (!modelView || !binPlacement || isInitializingUploadRef.current) {
      return
    }

    setPositionOffset((current) => clampHorizontalOffset(current))
  }, [
    modelView?.viewRevision,
    binPlacement?.widthMm,
    binPlacement?.depthMm,
    binPlacement?.wallHeightMm,
    gridfinitySettings.previewClearanceMm,
    gridfinitySettings.previewObjectRecessMm,
    clampHorizontalOffset,
    modelView,
    binPlacement,
  ])

  const handleHorizontalOffsetChange = useCallback(
    (offset) => {
      setRegenDebounceKind('transform')
      setPositionOffset(clampHorizontalOffset(offset))
    },
    [clampHorizontalOffset, setRegenDebounceKind],
  )

  const handleObjectRecessChange = useCallback(
    (recessMm) => {
      setRegenDebounceKind('transform')
      setGridfinitySettings((current) =>
        refreshPreviewPlacementFields(
          { ...current, previewObjectRecessMm: recessMm },
          modelView,
        ),
      )
    },
    [modelView, setRegenDebounceKind],
  )

  const handleRotate90 = useCallback(
    (axis) => {
      setRegenDebounceKind('discrete')
      setModelView((current) =>
        current ? rotateUserModel90(current, axis) : current,
      )
      setPositionOffset((current) => clampHorizontalOffset(current))
      setCameraFitRevision((key) => key + 1)
    },
    [clampHorizontalOffset, setRegenDebounceKind],
  )

  const handleCenterModel = useCallback(() => {
    setPositionOffset(ZERO_OFFSET)
  }, [])

  const handleResetPlacement = useCallback(() => {
    setModelView((current) =>
      current ? resetModelRotation(current) : current,
    )
    setPositionOffset(ZERO_OFFSET)
    setCameraFitRevision((key) => key + 1)
  }, [])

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
        modelView,
      ),
    )
  }, [modelView, setRegenDebounceKind])

  const handleResetPreviewObjectRecess = useCallback(() => {
    setRegenDebounceKind('discrete')
    setGridfinitySettings((current) =>
      refreshPreviewPlacementFields(
        {
          ...current,
          previewObjectRecessMm: roundMillimetersForDisplay(
            current.suggestedObjectRecessMm,
          ),
        },
        modelView,
      ),
    )
  }, [modelView, setRegenDebounceKind])

  const handleResetPreviewClearance = useCallback(() => {
    setRegenDebounceKind('discrete')
    setGridfinitySettings((current) =>
      refreshPreviewPlacementFields(
        {
          ...current,
          previewClearanceMm: roundMillimetersForDisplay(
            current.suggestedPreviewClearanceMm,
          ),
        },
        modelView,
      ),
    )
  }, [modelView, setRegenDebounceKind])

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
        return refreshPreviewPlacementFields(withClearance, modelView)
      })
    },
    [modelView, setRegenDebounceKind],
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
    (modelView?.modelId ?? 'none') +
    ':' +
    ((modelView?.viewRevision ?? 0) + cameraFitRevision)

  return (
    <div className="app-shell">
      <TopBar
        exportDisabled={exportStlDisabled}
        exportLoading={exportPreparing}
        exportLabel={exportStlLabel}
        exportFeedback={exportFeedback}
        exportFeedbackTone={exportFeedbackTone}
        onExportStl={handleExportStl}
      />
      <div className="app-body">
        <LeftSidebar
          onStlLoaded={handleStlLoaded}
          hasModel={modelView !== null}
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
          modelView={modelView}
          positionOffset={positionOffset}
          binPlacement={binPlacement}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={handleHorizontalOffsetChange}
          onObjectRecessChange={handleObjectRecessChange}
          onStlLoaded={handleStlLoaded}
          modelTransformSelected={modelTransformSelected}
          onSelectModelTransform={handleSelectModelTransform}
          onDeselectModelTransform={handleDeselectModelTransform}
          showUploadedModel={showUploadedModel}
          showBinShellGuide={showBinShellGuide}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
          cutoutStatusMessage={cutoutStatusMessage}
          cutoutStatusTone={cutoutStatusTone}
          cutoutError={cutoutError}
        />
        <RightSidebar
          hasModel={modelView !== null}
          dimensionsNumeric={modelView?.dimensionsNumeric ?? null}
          gridfinityRecommendation={modelView?.gridfinityRecommendation ?? null}
        />
      </div>
    </div>
  )
}

export default App
