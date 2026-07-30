import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import {
  disposeBooleanCutoutGeometryPair,
} from './lib/booleanCutout/manifoldToThreeGeometry.js'
import { runBooleanCutoutJob } from './lib/booleanCutout/runBooleanCutoutJob.js'
import { formatBooleanCutoutFailure } from './lib/booleanCutout/formatBooleanCutoutFailure.js'
import {
  buildBooleanCutoutGenerationFingerprint,
  isBooleanCutoutResultStale,
} from './lib/booleanCutout/booleanCutoutGenerationFingerprint.js'
import { exportBooleanCutoutStl } from './lib/booleanCutout/exportBooleanCutoutStl.js'
import { DEFAULT_EXTERIOR_FOOTPRINT_PROFILE } from './lib/gridfinity/blankBody/binExteriorFootprint.js'
import { DEFAULT_UNDERSIDE_HEIGHT_SCALE, DEFAULT_UNDERSIDE_VERTICAL_DISTRIBUTION } from './lib/gridfinity/blankBody/undersideHeightScale.js'
import { DEFAULT_SLOPE_INSET_PER_SIDE_MM } from './lib/gridfinity/blankBody/undersideSlopeInset.js'
import { isGridfinityDevToolsEnabled } from './lib/gridfinity/gridfinityDevTools.js'
import { roundMillimetersForDisplay } from './lib/gridfinity/formatMillimeters.js'
import './App.css'

const ZERO_OFFSET = { x: 0, y: 0, z: 0 }
const GRIDFINITY_DEV_TOOLS_ENABLED = isGridfinityDevToolsEnabled()

function App() {
  const [modelView, setModelView] = useState(null)
  const [gridfinitySettings, setGridfinitySettings] = useState(
    DEFAULT_GRIDFINITY_SETTINGS,
  )
  const [positionOffset, setPositionOffset] = useState(ZERO_OFFSET)
  const [binPreviewActive, setBinPreviewActive] = useState(false)
  const [cameraFitRevision, setCameraFitRevision] = useState(0)
  /** When set, matches modelView.modelId and shows the post-upload preview-ready modal. */
  const [previewReadyForModelId, setPreviewReadyForModelId] = useState(null)
  const [modelTransformSelected, setModelTransformSelected] = useState(false)
  const [booleanCutoutRenderGeometry, setBooleanCutoutRenderGeometry] =
    useState(null)
  const [booleanCutoutLoading, setBooleanCutoutLoading] = useState(false)
  const [booleanCutoutError, setBooleanCutoutError] = useState(null)
  const [booleanCutoutInfo, setBooleanCutoutInfo] = useState(null)
  const [showBooleanCutoutResult, setShowBooleanCutoutResult] = useState(false)
  const [booleanCutoutLastGenerationOk, setBooleanCutoutLastGenerationOk] =
    useState(false)
  const [exportFeedback, setExportFeedback] = useState(null)
  const [exportFeedbackTone, setExportFeedbackTone] = useState('info')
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
  const [devUndersideFlushDiagnostics, setDevUndersideFlushDiagnostics] = useState(null)
  const loadedModelIdRef = useRef(null)
  const ownedModelResourcesRef = useRef(null)
  const booleanCutoutAuthoritativeRef = useRef(null)
  const booleanCutoutRenderGeometryRef = useRef(null)
  const booleanCutoutFingerprintRef = useRef(null)

  const handleStlLoaded = useCallback((loadResult) => {
    const modelId = createModelId()
    setModelView(
      createModelViewState(loadResult.geometry, {
        modelId,
        sourceObjectUrl: loadResult.objectUrl,
        sourceFileName: loadResult.fileName,
      }),
    )
    setPositionOffset(ZERO_OFFSET)
    setBinPreviewActive(false)
    setPreviewReadyForModelId(modelId)
    setCameraFitRevision((key) => key + 1)
  }, [])

  const handleSelectModelTransform = useCallback(() => {
    setModelTransformSelected(true)
  }, [])

  const handleDeselectModelTransform = useCallback(() => {
    setModelTransformSelected(false)
  }, [])

  useEffect(() => {
    setModelTransformSelected(false)
    disposeBooleanCutoutGeometryPair({
      authoritativeGeometry: booleanCutoutAuthoritativeRef.current,
      renderGeometry: booleanCutoutRenderGeometryRef.current,
    })
    booleanCutoutAuthoritativeRef.current = null
    booleanCutoutRenderGeometryRef.current = null
    setBooleanCutoutRenderGeometry(null)
    setBooleanCutoutLoading(false)
    setBooleanCutoutError(null)
    setBooleanCutoutInfo(null)
    setShowBooleanCutoutResult(false)
    setBooleanCutoutLastGenerationOk(false)
    booleanCutoutFingerprintRef.current = null
    setDevUndersideFlushDiagnostics(null)
    setExportFeedback(null)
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

    const isNewUpload = modelView.modelId !== loadedModelIdRef.current
    if (isNewUpload) {
      loadedModelIdRef.current = modelView.modelId
      setGridfinitySettings(gridfinitySettingsFromModel(modelView))
      return
    }

    setGridfinitySettings((previous) =>
      mergeGridfinitySettingsFromModelView(previous, modelView),
    )
  }, [modelView, modelView?.viewRevision])

  const booleanCutoutGenerationFingerprint = useMemo(() => {
    if (!modelView) {
      return null
    }
    return buildBooleanCutoutGenerationFingerprint({
      modelId: modelView.modelId,
      viewRevision: modelView.viewRevision,
      positionOffset,
      gridfinitySettings,
      devUndersideStyle: GRIDFINITY_DEV_TOOLS_ENABLED ? devUndersideStyle : null,
      devExteriorFootprintProfile: GRIDFINITY_DEV_TOOLS_ENABLED
        ? devExteriorFootprintProfile
        : null,
      devUndersideHeightScale: GRIDFINITY_DEV_TOOLS_ENABLED
        ? devUndersideHeightScale
        : null,
      devUndersideVerticalDistribution: GRIDFINITY_DEV_TOOLS_ENABLED
        ? devUndersideVerticalDistribution
        : null,
      devSlopeInsetPerSide: GRIDFINITY_DEV_TOOLS_ENABLED ? devSlopeInsetPerSide : null,
    })
  }, [
    modelView?.modelId,
    modelView?.viewRevision,
    positionOffset.x,
    positionOffset.z,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
    gridfinitySettings.previewClearanceMm,
    gridfinitySettings.previewWallHeightMm,
    gridfinitySettings.previewObjectRecessMm,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  ])

  const booleanCutoutResultIsStale = useMemo(() => {
    if (!booleanCutoutRenderGeometry || !booleanCutoutLastGenerationOk) {
      return false
    }
    return isBooleanCutoutResultStale(
      booleanCutoutFingerprintRef.current,
      booleanCutoutGenerationFingerprint,
    )
  }, [
    booleanCutoutRenderGeometry,
    booleanCutoutLastGenerationOk,
    booleanCutoutGenerationFingerprint,
  ])

  useEffect(() => {
    if (booleanCutoutResultIsStale) {
      setExportFeedback('Regenerate cutout before exporting.')
      setExportFeedbackTone('error')
    }
  }, [booleanCutoutResultIsStale])

  const binPreview = useMemo(() => {
    if (
      !binPreviewActive ||
      !modelView?.dimensionsNumeric ||
      !modelView?.gridfinityRecommendation
    ) {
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
      visible: true,
      objectHeightMm: modelView.dimensionsNumeric.y,
      ...spec,
    }
  }, [
    binPreviewActive,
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
        binPreview,
      )

      return clampHorizontalPositionOffset(offset, {
        geometry: modelView.geometry,
        quaternion: rotation,
        basePosition,
        binPreview,
        previewClearanceMm: gridfinitySettings.previewClearanceMm,
      })
    },
    [modelView, binPreview, gridfinitySettings.previewClearanceMm],
  )

  useEffect(() => {
    if (!modelView || !binPreview?.visible) {
      return
    }

    setPositionOffset((current) => clampHorizontalOffset(current))
  }, [
    modelView?.viewRevision,
    binPreview?.widthMm,
    binPreview?.depthMm,
    binPreview?.wallHeightMm,
    gridfinitySettings.previewClearanceMm,
    gridfinitySettings.previewObjectRecessMm,
    clampHorizontalOffset,
    modelView,
    binPreview?.visible,
  ])

  const handleHorizontalOffsetChange = useCallback(
    (offset) => {
      setPositionOffset(clampHorizontalOffset(offset))
    },
    [clampHorizontalOffset],
  )

  const handlePreviewObjectRecessChange = useCallback(
    (recessMm) => {
      setGridfinitySettings((current) =>
        refreshPreviewPlacementFields(
          { ...current, previewObjectRecessMm: recessMm },
          modelView,
        ),
      )
    },
    [modelView],
  )

  const handleRotate90 = useCallback(
    (axis) => {
      setModelView((current) =>
        current ? rotateUserModel90(current, axis) : current,
      )
      setPositionOffset((current) => clampHorizontalOffset(current))
      setCameraFitRevision((key) => key + 1)
    },
    [clampHorizontalOffset],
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
  }, [modelView])

  const handleResetPreviewObjectRecess = useCallback(() => {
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
  }, [modelView])

  const handleResetPreviewClearance = useCallback(() => {
    setGridfinitySettings((current) =>
      refreshPreviewPlacementFields(
        {
          ...current,
          previewClearanceMm: current.suggestedPreviewClearanceMm,
        },
        modelView,
      ),
    )
  }, [modelView])

  const handleGridfinitySettingsChange = useCallback(
    (next) => {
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
    [modelView],
  )

  const handleUseRecommendedGridSize = useCallback(() => {
    setGridfinitySettings((current) => ({
      ...current,
      gridX: clampGridCellCount(current.suggestedGridX),
      gridY: clampGridCellCount(current.suggestedGridY),
    }))
  }, [])

  const handleToggleBinPreview = useCallback(() => {
    setBinPreviewActive((active) => {
      const next = !active
      if (next) {
        setPositionOffset(ZERO_OFFSET)
        setPreviewReadyForModelId(null)
      }
      return next
    })
  }, [])

  const handleCreatePreviewFromModal = useCallback(() => {
    setBinPreviewActive(true)
    setPositionOffset(ZERO_OFFSET)
    setPreviewReadyForModelId(null)
  }, [])

  const handleDismissPreviewReadyModal = useCallback(() => {
    setPreviewReadyForModelId(null)
  }, [])

  const handleGenerateCutoutTest = useCallback(async () => {
    if (!modelView || booleanCutoutLoading) {
      return
    }

    setBooleanCutoutLoading(true)
    setBooleanCutoutError(null)
    setBooleanCutoutInfo(null)
    setExportFeedback(null)

    try {
      const { authoritativeGeometry, renderGeometry, repairNotice, blankDiagnostics } =
        await runBooleanCutoutJob({
        modelView,
        gridfinitySettings,
        positionOffset,
        binPreview,
        devUndersideStyle: GRIDFINITY_DEV_TOOLS_ENABLED ? devUndersideStyle : undefined,
        devExteriorFootprintProfile: GRIDFINITY_DEV_TOOLS_ENABLED
          ? devExteriorFootprintProfile
          : undefined,
        devUndersideHeightScale: GRIDFINITY_DEV_TOOLS_ENABLED
          ? devUndersideHeightScale
          : undefined,
        devUndersideVerticalDistribution: GRIDFINITY_DEV_TOOLS_ENABLED
          ? devUndersideVerticalDistribution
          : undefined,
        devSlopeInsetPerSide: GRIDFINITY_DEV_TOOLS_ENABLED
          ? devSlopeInsetPerSide
          : undefined,
      })

      disposeBooleanCutoutGeometryPair({
        authoritativeGeometry: booleanCutoutAuthoritativeRef.current,
        renderGeometry: booleanCutoutRenderGeometryRef.current,
      })
      booleanCutoutAuthoritativeRef.current = authoritativeGeometry
      booleanCutoutRenderGeometryRef.current = renderGeometry
      setBooleanCutoutRenderGeometry(renderGeometry)
      setShowBooleanCutoutResult(true)
      setBooleanCutoutInfo(repairNotice)
      setDevUndersideFlushDiagnostics(
        GRIDFINITY_DEV_TOOLS_ENABLED ? blankDiagnostics?.undersideFlush ?? null : null,
      )
      setBooleanCutoutLastGenerationOk(true)
      booleanCutoutFingerprintRef.current = booleanCutoutGenerationFingerprint
      setExportFeedback(null)
    } catch (error) {
      setBooleanCutoutInfo(null)
      setDevUndersideFlushDiagnostics(null)
      setBooleanCutoutLastGenerationOk(false)
      setBooleanCutoutError(formatBooleanCutoutFailure(error, error.diagnostics))
    } finally {
      setBooleanCutoutLoading(false)
    }
  }, [
    modelView,
    gridfinitySettings,
    positionOffset,
    binPreview,
    booleanCutoutLoading,
    booleanCutoutGenerationFingerprint,
    devUndersideStyle,
    devExteriorFootprintProfile,
    devUndersideHeightScale,
    devUndersideVerticalDistribution,
    devSlopeInsetPerSide,
  ])

  const handleExportStl = useCallback(() => {
    if (!modelView || !booleanCutoutAuthoritativeRef.current) {
      return
    }

    if (booleanCutoutLoading) {
      return
    }

    if (!booleanCutoutLastGenerationOk) {
      setExportFeedback('Generate a cutout before exporting.')
      setExportFeedbackTone('error')
      return
    }

    if (
      isBooleanCutoutResultStale(
        booleanCutoutFingerprintRef.current,
        booleanCutoutGenerationFingerprint,
      )
    ) {
      setExportFeedback('Regenerate cutout before exporting.')
      setExportFeedbackTone('error')
      return
    }

    try {
      const { filename } = exportBooleanCutoutStl({
        authoritativeGeometry: booleanCutoutAuthoritativeRef.current,
        sourceFileName: modelView.sourceFileName,
        gridX: gridfinitySettings.gridX,
        gridY: gridfinitySettings.gridY,
      })
      setExportFeedback(`Download started: ${filename}`)
      setExportFeedbackTone('success')
    } catch (error) {
      setExportFeedback(
        error instanceof Error ? error.message : 'Export failed.',
      )
      setExportFeedbackTone('error')
    }
  }, [
    modelView,
    booleanCutoutLoading,
    booleanCutoutLastGenerationOk,
    booleanCutoutGenerationFingerprint,
    gridfinitySettings.gridX,
    gridfinitySettings.gridY,
  ])

  const exportStlDisabled =
    !modelView ||
    !booleanCutoutAuthoritativeRef.current ||
    booleanCutoutLoading ||
    !booleanCutoutLastGenerationOk

  const exportStlLabel = booleanCutoutLoading ? 'Generating...' : 'Export STL'

  const handleToggleBooleanCutoutView = useCallback((visible) => {
    setShowBooleanCutoutResult(visible)
  }, [])

  const showPreviewReadyModal =
    modelView !== null &&
    previewReadyForModelId !== null &&
    previewReadyForModelId === modelView.modelId &&
    modelView.dimensionsMm != null &&
    modelView.gridfinityRecommendation != null

  const cameraFitKey =
    (modelView?.modelId ?? 'none') +
    ':' +
    ((modelView?.viewRevision ?? 0) + cameraFitRevision)

  return (
    <div className="app-shell">
      <TopBar
        exportDisabled={exportStlDisabled}
        exportLoading={booleanCutoutLoading}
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
          cutoutTestLoading={booleanCutoutLoading}
          cutoutTestError={booleanCutoutError}
          cutoutTestInfo={booleanCutoutInfo}
          cutoutTestHasResult={booleanCutoutRenderGeometry != null}
          showBooleanCutoutResult={showBooleanCutoutResult}
          onGenerateCutoutTest={handleGenerateCutoutTest}
          onToggleBooleanCutoutView={handleToggleBooleanCutoutView}
          devUndersideStyle={devUndersideStyle}
          onDevUndersideStyleChange={setDevUndersideStyle}
          devExteriorFootprintProfile={devExteriorFootprintProfile}
          onDevExteriorFootprintProfileChange={setDevExteriorFootprintProfile}
          devUndersideHeightScale={devUndersideHeightScale}
          onDevUndersideHeightScaleChange={setDevUndersideHeightScale}
          devUndersideVerticalDistribution={devUndersideVerticalDistribution}
          onDevUndersideVerticalDistributionChange={setDevUndersideVerticalDistribution}
          devSlopeInsetPerSide={devSlopeInsetPerSide}
          onDevSlopeInsetPerSideChange={setDevSlopeInsetPerSide}
          devUndersideFlushDiagnostics={devUndersideFlushDiagnostics}
        />
        <Workspace
          modelView={modelView}
          positionOffset={positionOffset}
          binPreview={binPreview}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={handleHorizontalOffsetChange}
          onPreviewObjectRecessChange={handlePreviewObjectRecessChange}
          onStlLoaded={handleStlLoaded}
          showPreviewReadyModal={showPreviewReadyModal}
          onCreatePreview={handleCreatePreviewFromModal}
          onDismissPreviewReady={handleDismissPreviewReadyModal}
          modelTransformSelected={modelTransformSelected}
          onSelectModelTransform={handleSelectModelTransform}
          onDeselectModelTransform={handleDeselectModelTransform}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
        />
        <RightSidebar
          hasModel={modelView !== null}
          dimensionsMm={modelView?.dimensionsMm ?? null}
          gridfinityRecommendation={modelView?.gridfinityRecommendation ?? null}
          binPreviewActive={binPreviewActive}
          onToggleBinPreview={handleToggleBinPreview}
        />
      </div>
    </div>
  )
}

export default App
