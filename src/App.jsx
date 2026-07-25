import { useCallback, useEffect, useMemo, useState } from 'react'
import TopBar from './components/TopBar/TopBar.jsx'
import LeftSidebar from './components/LeftSidebar/LeftSidebar.jsx'
import RightSidebar from './components/RightSidebar/RightSidebar.jsx'
import Workspace from './components/Workspace/Workspace.jsx'
import { createModelViewState, resetModelRotation } from './lib/modelOrientation/modelView.js'
import { defaultBinHeightMm } from './lib/gridfinity/defaultBinHeight.js'
import './App.css'

const DEFAULT_GRIDFINITY_SETTINGS = {
  gridX: 1,
  gridY: 1,
  heightMm: 42,
  clearanceMm: 1,
}

const ZERO_OFFSET = { x: 0, y: 0, z: 0 }

function gridfinitySettingsFromModel(modelView) {
  const modelHeight = Number.parseFloat(modelView.dimensionsMm.y)

  return {
    gridX: modelView.gridfinityRecommendation.gridX,
    gridY: modelView.gridfinityRecommendation.gridY,
    heightMm: defaultBinHeightMm(
      modelHeight,
      modelView.gridfinityRecommendation.clearanceMm,
    ),
    clearanceMm: modelView.gridfinityRecommendation.clearanceMm,
  }
}

function App() {
  const [modelView, setModelView] = useState(null)
  const [gridfinitySettings, setGridfinitySettings] = useState(
    DEFAULT_GRIDFINITY_SETTINGS,
  )
  const [positionOffset, setPositionOffset] = useState(ZERO_OFFSET)
  const [binPreviewActive, setBinPreviewActive] = useState(false)
  const [cameraFitRevision, setCameraFitRevision] = useState(0)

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
      return
    }
    setGridfinitySettings(gridfinitySettingsFromModel(modelView))
  }, [modelView])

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
    if (!binPreviewActive || !modelView?.gridfinityRecommendation) {
      return null
    }

    return {
      visible: true,
      gridX: modelView.gridfinityRecommendation.gridX,
      gridY: modelView.gridfinityRecommendation.gridY,
      heightMm: gridfinitySettings.heightMm,
    }
  }, [
    binPreviewActive,
    modelView?.gridfinityRecommendation,
    gridfinitySettings.heightMm,
  ])

  const cameraFitKey = (modelView?.viewRevision ?? 0) + cameraFitRevision

  useEffect(() => {
    return () => {
      modelView?.geometry?.dispose()
    }
  }, [modelView])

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
          onGridfinitySettingsChange={setGridfinitySettings}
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
