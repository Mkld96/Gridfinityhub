import UploadStlButton from './UploadStlButton.jsx'
import ModelPlacementControls from './ModelPlacementControls.jsx'
import GridfinitySettings from './GridfinitySettings.jsx'
import DevUndersideStyleControls from './DevUndersideStyleControls.jsx'
import { isGridfinityDevToolsEnabled } from '../../lib/gridfinity/gridfinityDevTools.js'
import '../sidebar-shared.css'

const showGridfinityDevTools = isGridfinityDevToolsEnabled()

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
  cutoutObjects = [],
  selectedObjectId,
  onSelectObject,
  onToggleObjectVisible,
  onToggleObjectEnabled,
  onDeleteObject,
  onAddModel,
  objectsOutsideBin = [],
  devUndersideStyle,
  onDevUndersideStyleChange,
  devExteriorFootprintProfile,
  onDevExteriorFootprintProfileChange,
  devUndersideHeightScale,
  onDevUndersideHeightScaleChange,
  devUndersideVerticalDistribution,
  onDevUndersideVerticalDistributionChange,
  devSlopeInsetPerSide,
  onDevSlopeInsetPerSideChange,
  devUndersideFlushDiagnostics,
}) {
  return (
    <aside className="sidebar sidebar--left" aria-label="Tools">
      <div className="sidebar__header">
        <h2 className="sidebar__title">Tools</h2>
      </div>
      <div className="sidebar__content">
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Model</h3>
          <UploadStlButton onStlLoaded={onStlLoaded} disabled={hasModel} />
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
            cutoutObjects={cutoutObjects}
            selectedObjectId={selectedObjectId}
            onSelectObject={onSelectObject}
            onToggleObjectVisible={onToggleObjectVisible}
            onToggleObjectEnabled={onToggleObjectEnabled}
            onDeleteObject={onDeleteObject}
            onAddModel={onAddModel}
            objectsOutsideBin={objectsOutsideBin}
          />
        </section>
        {showGridfinityDevTools ? (
          <section className="sidebar__section">
            <h3 className="sidebar__section-title">Dev underside</h3>
            <DevUndersideStyleControls
              value={devUndersideStyle}
              disabled={!hasModel}
              onChange={onDevUndersideStyleChange}
              exteriorFootprintProfile={devExteriorFootprintProfile}
              onExteriorFootprintProfileChange={onDevExteriorFootprintProfileChange}
              undersideHeightScale={devUndersideHeightScale}
              onUndersideHeightScaleChange={onDevUndersideHeightScaleChange}
              undersideVerticalDistribution={devUndersideVerticalDistribution}
              onUndersideVerticalDistributionChange={
                onDevUndersideVerticalDistributionChange
              }
              slopeInsetPerSide={devSlopeInsetPerSide}
              onSlopeInsetPerSideChange={onDevSlopeInsetPerSideChange}
              flushDiagnostics={devUndersideFlushDiagnostics}
            />
          </section>
        ) : null}
      </div>
    </aside>
  )
}
