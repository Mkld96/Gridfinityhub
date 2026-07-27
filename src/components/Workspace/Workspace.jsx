import Scene3D from './Scene3D.jsx'
import WorkspaceUploadModal from './WorkspaceUploadModal.jsx'
import WorkspacePreviewReadyModal from './WorkspacePreviewReadyModal.jsx'
import WorkspacePreviewLegend from './WorkspacePreviewLegend.jsx'
import './Workspace.css'

export default function Workspace({
  modelView,
  positionOffset,
  binPreview,
  cameraFitKey,
  onHorizontalOffsetChange,
  onPreviewObjectRecessChange,
  onStlLoaded,
  showPreviewReadyModal,
  onCreatePreview,
  onDismissPreviewReady,
  modelTransformSelected,
  onSelectModelTransform,
  onDeselectModelTransform,
  showBooleanCutoutResult,
  booleanCutoutRenderGeometry,
}) {
  const showClearanceLegend =
    modelView != null &&
    binPreview?.visible === true &&
    (binPreview.previewClearanceMm ?? 0) > 0

  return (
    <main className="workspace" aria-label="3D workspace">
      <div className="workspace__viewport">
        <Scene3D
          modelView={modelView}
          positionOffset={positionOffset}
          binPreview={binPreview}
          cameraFitKey={cameraFitKey}
          onHorizontalOffsetChange={onHorizontalOffsetChange}
          onPreviewObjectRecessChange={onPreviewObjectRecessChange}
          modelTransformSelected={modelTransformSelected}
          onSelectModelTransform={onSelectModelTransform}
          onDeselectModelTransform={onDeselectModelTransform}
          showBooleanCutoutResult={showBooleanCutoutResult}
          booleanCutoutRenderGeometry={booleanCutoutRenderGeometry}
        />
        {showClearanceLegend ? <WorkspacePreviewLegend /> : null}
        {!modelView ? (
          <WorkspaceUploadModal onStlLoaded={onStlLoaded} />
        ) : null}
        {showPreviewReadyModal && modelView ? (
          <WorkspacePreviewReadyModal
            dimensionsMm={modelView.dimensionsMm}
            gridfinityRecommendation={modelView.gridfinityRecommendation}
            onCreatePreview={onCreatePreview}
            onAdjustFirst={onDismissPreviewReady}
          />
        ) : null}
      </div>
    </main>
  )
}
