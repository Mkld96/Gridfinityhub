import UploadStlButton from './UploadStlButton.jsx'
import ModelPlacementControls from './ModelPlacementControls.jsx'
import GridfinitySettings from './GridfinitySettings.jsx'
import DevUndersideStyleControls from './DevUndersideStyleControls.jsx'
import { isGridfinityDevToolsEnabled } from '../../lib/gridfinity/gridfinityDevTools.js'
import '../sidebar-shared.css'

const showGridfinityDevTools = isGridfinityDevToolsEnabled()

export default function LeftSidebar({
  onCloseSidebar,
  showCloseButton = false,
  onStlLoaded,
  hasModel,
  onRotate90X,
  onRotate90Y,
  onRotate90Z,
  onCenterModel,
  onResetPlacement,
  centerModelDisabled = true,
  gridfinitySettings,
  onGridfinitySettingsChange,
  onSettingsTransactionStart,
  onSettingsTransactionCommit,
  onResetPreviewWallHeight,
  onResetPreviewObjectRecess,
  onResetPreviewClearance,
  onUseRecommendedGridSize,
  cutoutObjects = [],
  selectedObjectId,
  selectedObjectIds = [],
  onSelectObject,
  onSelectAllObjects,
  onClearSelection,
  onToggleObjectVisible,
  onToggleObjectEnabled,
  onDeleteObject,
  onAddModel,
  onCopySelectedModel,
  onPasteModel,
  canCopySelectedModel = false,
  canPasteModel = false,
  modelCopyPasteEnabled = false,
  onMultipleObjectsPanelOpenChange,
  arrangeMeasurements = null,
  snapAlignmentEnabled = true,
  onSnapAlignmentEnabledChange,
  moveSelectionTogether = false,
  onMoveSelectionTogetherChange,
  onAlignObjects,
  onDistributeEqualCenters,
  onDistributeEqualGaps,
  onApplyExactGap,
  placementWarnings = [],
  highlightManualGridControls = false,
  accurateBackgroundModel = true,
  onAccurateBackgroundModelChange,
  showInstantCutouts = true,
  onShowInstantCutoutsChange,
  instantPreviewStatusByObjectId = {},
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
    <aside id="left-sidebar" className="sidebar sidebar--left" aria-label="Tools">
      <div className="sidebar__header">
        <h2 className="sidebar__title">Tools</h2>
        {showCloseButton ? (
          <button
            type="button"
            className="sidebar__close"
            onClick={onCloseSidebar}
            aria-label="Close tools panel"
          >
            Close
          </button>
        ) : null}
      </div>
      <div className="sidebar__content">
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Model</h3>
          <UploadStlButton
            onStlLoaded={onStlLoaded}
            loadedModelCount={cutoutObjects.length}
          />
        </section>
        <section className="sidebar__section">
          <h3 className="sidebar__section-title">Placement</h3>
          <ModelPlacementControls
            disabled={!hasModel}
            centerModelDisabled={centerModelDisabled}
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
            onSettingsTransactionStart={onSettingsTransactionStart}
            onSettingsTransactionCommit={onSettingsTransactionCommit}
            onResetPreviewWallHeight={onResetPreviewWallHeight}
            onResetPreviewObjectRecess={onResetPreviewObjectRecess}
            onResetPreviewClearance={onResetPreviewClearance}
            onUseRecommendedGridSize={onUseRecommendedGridSize}
            cutoutObjects={cutoutObjects}
            selectedObjectId={selectedObjectId}
            selectedObjectIds={selectedObjectIds}
            onSelectObject={onSelectObject}
            onSelectAllObjects={onSelectAllObjects}
            onClearSelection={onClearSelection}
            onToggleObjectVisible={onToggleObjectVisible}
            onToggleObjectEnabled={onToggleObjectEnabled}
            onDeleteObject={onDeleteObject}
            onAddModel={onAddModel}
            onCopySelectedModel={onCopySelectedModel}
            onPasteModel={onPasteModel}
            canCopySelectedModel={canCopySelectedModel}
            canPasteModel={canPasteModel}
            modelCopyPasteEnabled={modelCopyPasteEnabled}
            onMultipleObjectsPanelOpenChange={onMultipleObjectsPanelOpenChange}
            arrangeMeasurements={arrangeMeasurements}
            snapAlignmentEnabled={snapAlignmentEnabled}
            onSnapAlignmentEnabledChange={onSnapAlignmentEnabledChange}
            moveSelectionTogether={moveSelectionTogether}
            onMoveSelectionTogetherChange={onMoveSelectionTogetherChange}
            onAlignObjects={onAlignObjects}
            onDistributeEqualCenters={onDistributeEqualCenters}
            onDistributeEqualGaps={onDistributeEqualGaps}
            onApplyExactGap={onApplyExactGap}
            placementWarnings={placementWarnings}
            highlightManualGridControls={highlightManualGridControls}
            accurateBackgroundModel={accurateBackgroundModel}
            onAccurateBackgroundModelChange={onAccurateBackgroundModelChange}
            showInstantCutouts={showInstantCutouts}
            onShowInstantCutoutsChange={onShowInstantCutoutsChange}
            instantPreviewStatusByObjectId={instantPreviewStatusByObjectId}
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
