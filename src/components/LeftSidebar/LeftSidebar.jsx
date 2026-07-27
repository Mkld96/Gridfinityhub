import UploadStlButton from './UploadStlButton.jsx'
import ModelPlacementControls from './ModelPlacementControls.jsx'
import GridfinitySettings from './GridfinitySettings.jsx'
import CutoutTestControls from './CutoutTestControls.jsx'
import '../sidebar-shared.css'

export default function LeftSidebar({
  onStlLoaded,
  hasModel,
  onRotate90X,
  onRotate90Y,
  onRotate90Z,
  onCenterModel,
  onResetPlacement,
  gridfinitySettings,
  onGridfinitySettingsChange,
  onResetPreviewWallHeight,
  onResetPreviewObjectRecess,
  onResetPreviewClearance,
  onUseRecommendedGridSize,
  cutoutTestLoading,
  cutoutTestError,
  cutoutTestInfo,
  cutoutTestHasResult,
  showBooleanCutoutResult,
  onGenerateCutoutTest,
  onToggleBooleanCutoutView,
}) {
  return (
    <aside className="sidebar sidebar--left" aria-label="Tools">
      <div className="sidebar__header">
        <h2 className="sidebar__title">Tools</h2>
      </div>
      <div className="sidebar__content">
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Model</h3>
          <UploadStlButton onStlLoaded={onStlLoaded} />
        </section>
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Placement</h3>
          <ModelPlacementControls
            disabled={!hasModel}
            onRotate90X={onRotate90X}
            onRotate90Y={onRotate90Y}
            onRotate90Z={onRotate90Z}
            onCenterModel={onCenterModel}
            onResetPlacement={onResetPlacement}
          />
        </section>
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Gridfinity</h3>
          <GridfinitySettings
            disabled={!hasModel}
            settings={gridfinitySettings}
            onChange={onGridfinitySettingsChange}
            onResetPreviewWallHeight={onResetPreviewWallHeight}
            onResetPreviewObjectRecess={onResetPreviewObjectRecess}
            onResetPreviewClearance={onResetPreviewClearance}
            onUseRecommendedGridSize={onUseRecommendedGridSize}
          />
        </section>
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Cutout test (POC)</h3>
          <CutoutTestControls
            disabled={!hasModel}
            loading={cutoutTestLoading}
            hasResult={cutoutTestHasResult}
            showBooleanResult={showBooleanCutoutResult}
            errorMessage={cutoutTestError}
            infoMessage={cutoutTestInfo}
            onGenerate={onGenerateCutoutTest}
            onToggleView={onToggleBooleanCutoutView}
          />
        </section>
      </div>
    </aside>
  )
}
