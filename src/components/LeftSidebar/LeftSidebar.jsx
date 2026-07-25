import UploadStlButton from './UploadStlButton.jsx'
import ResetRotationButton from './ResetRotationButton.jsx'
import CenterObjectButton from './CenterObjectButton.jsx'
import GridfinitySettings from './GridfinitySettings.jsx'
import '../sidebar-shared.css'

export default function LeftSidebar({
  onStlLoaded,
  hasModel,
  onResetRotation,
  onCenterObject,
  gridfinitySettings,
  onGridfinitySettingsChange,
  onResetPreviewWallHeight,
  onResetPreviewObjectRecess,
  onResetPreviewClearance,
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
          <h3 className="sidebar__section-title">Rotation</h3>
          <ResetRotationButton
            disabled={!hasModel}
            onClick={onResetRotation}
          />
          <CenterObjectButton
            disabled={!hasModel}
            onClick={onCenterObject}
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
          />
        </section>
      </div>
    </aside>
  )
}
