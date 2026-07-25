import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import TopBar from './components/TopBar/TopBar.jsx'
import LeftSidebar from './components/LeftSidebar/LeftSidebar.jsx'
import RightSidebar from './components/RightSidebar/RightSidebar.jsx'
import Workspace from './components/Workspace/Workspace.jsx'
import { createModelViewState, resetModelRotation } from './lib/modelOrientation/modelView.js'
import { computePreviewBinSpec } from './lib/gridfinity/previewBinDimensions.js'
import { clampPreviewClearanceMm } from './lib/gridfinity/previewClearance.js'
import {
  computeSuggestedObjectRecessMm,
} from './lib/gridfinity/previewObjectRecess.js'
import { PREVIEW_BASE_HEIGHT_MM } from './lib/gridfinity/previewBinLayout.js'
import {
  DEFAULT_GRIDFINITY_SETTINGS,
  gridfinitySettingsFromModel,
  mergeGridfinitySettingsFromModelView,
  refreshPreviewPlacementFields,
} from './lib/gridfinity/gridfinitySettingsState.js'
import './App.css'

const ZERO_OFFSET = { x: 0, y: 0, z: 0 }

function App() {
  const [modelView, setModelView] = useState(null)
  const [gridfinitySettings, setGridfinitySettings] = useState(
    DEFAULT_GRIDFINITY_SETTINGS,
  )
  const [positionOffset, setPositionOffset] = useState(ZERO_OFFSET)
  const [binPreviewActive, setBinPreviewActive] = useState(false)
  const [cameraFitRevision, setCameraFitRevision] = useState(0)
  const loadedGeometryRef = useRef(null)

  const handleStlLoaded = useCallback((geometry) => {
    setModelView((current) => {
      current?.geometry?.dispose()
      return createModelViewState(geometry)
    })
    setPositionOffset(ZERO_OFFSET)
    setBinPreviewActive(false)
  }, [])

  useEffect(() => {
    if (!modelView) {
      loadedGeometryRef.current = null
      return
    }

    const isNewUpload = modelView.geometry !== loadedGeometryRef.current
    if (isNewUpload) {
      loadedGeometryRef.current = modelView.geometry
      setGridfinitySettings(gridfinitySettingsFromModel(modelView))
      return
    }

    setGridfinitySettings((previous) =>
      mergeGridfinitySettingsFromModelView(previous, modelView),
    )
  }, [modelView, modelView?.viewRevision])

  const handleResetRotation = useCallback(() => {
    setModelView((current) =>
      current ? resetModelRotation(current) : current,
    )
    setPositionOffset(ZERO_OFFSET)
  }, [])

  const handleCenterObject = useCallback(() => {
    setPositionOffset(ZERO_OFFSET)
    setCameraFitRevision((key) => key + 1)
  }, [])

  const handleResetPreviewWallHeight = useCallback(() => {
    setGridfinitySettings((current) =>
      refreshPreviewPlacementFields({
        ...current,
        previewWallHeightMm: current.suggestedWallHeightMm,
      }),
    )
  }, [])

  const handleResetPreviewObjectRecess = useCallback(() => {
    setGridfinitySettings((current) => {
      const binTopY =
        PREVIEW_BASE_HEIGHT_MM + (current.previewWallHeightMm ?? 0)
      const suggested = computeSuggestedObjectRecessMm(
        current.objectHeightMm,
        binTopY,
        PREVIEW_BASE_HEIGHT_MM,
      )
      return refreshPreviewPlacementFields({
        ...current,
        previewObjectRecessMm: suggested,
        suggestedObjectRecessMm: suggested,
      })
    })
  }, [])

  const handleResetPreviewClearance = useCallback(() => {
    setGridfinitySettings((current) => ({
      ...current,
      previewClearanceMm: current.suggestedPreviewClearanceMm,
    }))
  }, [])

  const handleGridfinitySettingsChange = useCallback((next) => {
    setGridfinitySettings((current) => {
      const merged = { ...current, ...next }
      const withClearance = {
        ...merged,
        previewClearanceMm: clampPreviewClearanceMm(
          next.previewClearanceMm !== undefined
            ? next.previewClearanceMm
            : merged.previewClearanceMm,
        ),
      }
      return refreshPreviewPlacementFields(withClearance)
    })
  }, [])

  const handleToggleBinPreview = useCallback(() => {
    setBinPreviewActive((active) => {
      const next = !active
      if (next) {
        setPositionOffset(ZERO_OFFSET)
      }
      return next
    })
    setCameraFitRevision((key) => key + 1)
  }, [])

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
        previewClearanceMm: gridfinitySettings.previewClearanceMm,
        previewWallHeightMm: gridfinitySettings.previewWallHeightMm,
        previewObjectRecessMm: gridfinitySettings.previewObjectRecessMm,
      },
    )

    return {
      visible: true,
      ...spec,
    }
  }, [
    binPreviewActive,
    modelView?.dimensionsNumeric,
    modelView?.gridfinityRecommendation,
    modelView?.viewRevision,
    gridfinitySettings.previewClearanceMm,
    gridfinitySettings.previewWallHeightMm,
    gridfinitySettings.previewObjectRecessMm,
  ])

  const cameraFitKey = (modelView?.viewRevision ?? 0) + cameraFitRevision

  return (
    <div className="app-shell">
      <TopBar />
      <div className="app-body">
        <LeftSidebar
          onStlLoaded={handleStlLoaded}
          hasModel={modelView !== null}
          onResetRotation={handleResetRotation}
          onCenterObject={handleCenterObject}
          gridfinitySettings={gridfinitySettings}
          onGridfinitySettingsChange={handleGridfinitySettingsChange}
          onResetPreviewWallHeight={handleResetPreviewWallHeight}
          onResetPreviewObjectRecess={handleResetPreviewObjectRecess}
          onResetPreviewClearance={handleResetPreviewClearance}
        />
        <Workspace
          modelView={modelView}
          positionOffset={positionOffset}
          binPreview={binPreview}
          cameraFitKey={cameraFitKey}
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
